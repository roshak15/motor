import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MotorPartId, MotorTelemetryState } from '../contracts/MotorState';
import { buildLabWorkbench, type LabWorkbenchRig } from './labWorkbench';
import { MagneticFieldVisual } from './magneticFieldVisual';
import { buildMotorAssemblyRig, type MotorAssemblyRig } from './motorGeometryBuilder';
import { MOTOR_PARTS_CATALOG } from './motorPartsCatalog';
import { PowerFlowArrows } from './powerFlowArrows';
import { auditSceneBudget, type SceneBudgetReport } from './sceneAudit';

export type PartSelectedCallback = (partId: MotorPartId | null) => void;

export interface XrSessionEndEventTarget {
  addEventListener(type: 'sessionend', listener: () => void): void;
  removeEventListener(type: 'sessionend', listener: () => void): void;
}

/**
 * Attaches a `sessionend` resize handler to the WebXR manager (or compatible target)
 * and returns an idempotent cleanup function for `dispose()`.
 */
export function bindXrSessionEndResize(
  xrTarget: XrSessionEndEventTarget,
  onResize: () => void,
): () => void {
  let bound = true;
  const handleSessionEnd = (): void => {
    onResize();
  };
  xrTarget.addEventListener('sessionend', handleSessionEnd);
  return () => {
    if (!bound) {
      return;
    }
    bound = false;
    xrTarget.removeEventListener('sessionend', handleSessionEnd);
  };
}

export class MotorSceneController {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly motorRoot: THREE.Group;

  private readonly container: HTMLElement;
  private readonly rig: MotorAssemblyRig;
  private readonly fieldVisual: MagneticFieldVisual;
  private readonly powerFlowArrows: PowerFlowArrows;
  private readonly workbench: LabWorkbenchRig;
  private readonly envRenderTarget: THREE.WebGLRenderTarget;

  private targetExplodeFactor = 0;
  private currentExplodeFactor = 0;
  private showMagneticField = true;
  private showPowerFlow = true;
  private selectedPartId: MotorPartId | null = null;
  private onPartSelected: PartSelectedCallback | null = null;

  // Pre-allocated raycasting helpers (zero allocation in render/pointer paths)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly rayHits: THREE.Intersection[] = [];
  private pointerDownX = 0;
  private pointerDownY = 0;
  private readonly unbindXrSessionEnd: () => void;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = false;
    this.renderer.xr.enabled = true;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1220);

    // One-time PMREM RoomEnvironment for crisp metallic PBR reflections (zero extra draw calls)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnvironment = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnvironment.dispose();
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.02, 40);
    this.camera.position.set(0.54, 0.34, 0.62);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 3.5;
    this.controls.target.set(0.02, 0.02, 0);
    this.controls.update();

    // Studio PBR lighting (no dynamic shadows for Quest 3 budget readiness)
    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 1.35);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(1.6, 2.2, 1.8);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    fillLight.position.set(-1.5, 0.8, -1.2);
    this.scene.add(hemiLight, keyLight, fillLight);

    // Laboratory workbench & reference grid
    this.workbench = buildLabWorkbench();
    this.scene.add(this.workbench.group);

    // Motor assembly root (detachable/movable/scalable in WebXR STOP 3)
    this.motorRoot = new THREE.Group();
    this.motorRoot.name = 'motor_stage_root';
    this.scene.add(this.motorRoot);

    this.rig = buildMotorAssemblyRig();
    this.fieldVisual = new MagneticFieldVisual();
    this.powerFlowArrows = new PowerFlowArrows();
    this.motorRoot.add(this.rig.root, this.fieldVisual.root, this.powerFlowArrows.root);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
    this.unbindXrSessionEnd = bindXrSessionEndResize(this.renderer.xr, this.handleResize);
  }

  setOnPartSelected(callback: PartSelectedCallback | null): void {
    this.onPartSelected = callback;
  }

  setExplodeTarget(value: number): void {
    this.targetExplodeFactor = Math.max(0, Math.min(1, value));
  }

  getExplodeTarget(): number {
    return this.targetExplodeFactor;
  }

  setShowMagneticField(show: boolean): void {
    this.showMagneticField = show;
  }

  setShowPowerFlow(show: boolean): void {
    this.showPowerFlow = show;
  }

  setWorkbenchVisible(visible: boolean): void {
    this.workbench.group.visible = visible;
  }

  getCurrentExplodeFactor(): number {
    return this.currentExplodeFactor;
  }

  setSelectedPart(partId: MotorPartId | null): void {
    this.selectedPartId = partId;
  }

  getSelectedPart(): MotorPartId | null {
    return this.selectedPartId;
  }

  resetCamera(): void {
    this.camera.position.set(0.54, 0.34, 0.62);
    this.controls.target.set(0.02, 0.02, 0);
    this.controls.update();
  }

  focusTerminalBox(): void {
    const liftY =
      MOTOR_PARTS_CATALOG.terminal_box.explodeOffset[1] * this.currentExplodeFactor;
    this.camera.position.set(0.16, 0.38 + liftY, 0.22);
    this.controls.target.set(0, 0.145 + liftY, 0);
    this.controls.update();
  }

  getSceneAudit(): SceneBudgetReport {
    return auditSceneBudget(this.motorRoot);
  }

  renderFrame(telemetry: MotorTelemetryState, realDtS: number): void {
    // @per-frame-begin
    const smoothRate = Math.min(1, realDtS * 8);
    this.currentExplodeFactor +=
      (this.targetExplodeFactor - this.currentExplodeFactor) * smoothRate;
    if (Math.abs(this.targetExplodeFactor - this.currentExplodeFactor) < 0.0005) {
      this.currentExplodeFactor = this.targetExplodeFactor;
    }

    this.rig.updateFromTelemetry(telemetry, this.currentExplodeFactor, this.selectedPartId);
    const coreOffsetX =
      MOTOR_PARTS_CATALOG.stator_core.explodeOffset[0] * this.currentExplodeFactor;
    this.fieldVisual.update(telemetry, coreOffsetX, this.showMagneticField);
    this.powerFlowArrows.update(telemetry, this.currentExplodeFactor, this.showPowerFlow);

    if (!this.renderer.xr.isPresenting) {
      this.controls.update();
    }
    this.renderer.render(this.scene, this.camera);
    // @per-frame-end
  }

  resize(): void {
    if (this.renderer.xr.isPresenting) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.unbindXrSessionEnd();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.onPartSelected = null;
    this.controls.dispose();
    this.rig.dispose();
    this.fieldVisual.dispose();
    this.powerFlowArrows.dispose();
    this.workbench.dispose();
    this.scene.environment = null;
    this.envRenderTarget.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const moveDist = Math.hypot(
      event.clientX - this.pointerDownX,
      event.clientY - this.pointerDownY,
    );
    if (moveDist > 5) {
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.rayHits.length = 0;
    this.raycaster.intersectObject(this.rig.root, true, this.rayHits);

    // Skip invisible meshes; when stator_frame is translucent (> 25 % exploded),
    // prefer inner parts directly behind it, falling back to stator_frame if nothing else was hit.
    let hitPart: MotorPartId | null = null;
    let fallbackTranslucentFrame = false;
    const frameTranslucent = this.currentExplodeFactor > 0.25;

    for (let i = 0; i < this.rayHits.length; i++) {
      const hitObj = this.rayHits[i]!.object;
      if (!hitObj.visible) {
        continue;
      }
      const candidate = hitObj.userData['partId'] as MotorPartId | undefined;
      if (!candidate) {
        continue;
      }
      if (frameTranslucent && candidate === 'stator_frame') {
        fallbackTranslucentFrame = true;
        continue;
      }
      hitPart = candidate;
      break;
    }

    if (hitPart === null && fallbackTranslucentFrame) {
      hitPart = 'stator_frame';
    }

    this.selectedPartId = hitPart;
    if (this.onPartSelected) {
      this.onPartSelected(hitPart);
    }
  };
}
