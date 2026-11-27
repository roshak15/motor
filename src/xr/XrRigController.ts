import * as THREE from 'three';
import type { MotorSceneController } from '../scene/MotorSceneController';
import type { VrControlConsole } from './vrControlConsole';
import {
  createHandInput,
  GrabScaleController,
  PinchDetector,
  type XrHandInput,
} from './xrGrabScaleController';

export const HAND_JOINT_NAMES: readonly XRHandJoint[] = [
  'wrist',
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-metacarpal',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-metacarpal',
  'middle-finger-phalanx-proximal',
  'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal',
  'middle-finger-tip',
  'ring-finger-metacarpal',
  'ring-finger-phalanx-proximal',
  'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal',
  'ring-finger-tip',
  'pinky-finger-metacarpal',
  'pinky-finger-phalanx-proximal',
  'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal',
  'pinky-finger-tip',
] as const;

const GRAB_REACH_BASE_M = 0.35;
const GRAB_REACH_SCALE_M = 0.35;

function isFiniteMatrix4(mat: THREE.Matrix4): boolean {
  const e = mat.elements;
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(e[i]!)) {
      return false;
    }
  }
  return true;
}

/**
 * Lightweight WebXR controller rays, grip markers, and 25-joint hand visuals.
 * Constructible in headless Node without WebGL for scene budget audits.
 */
export class XrInputVisuals {
  readonly root: THREE.Group;
  readonly rayLines: [THREE.Line, THREE.Line];
  readonly handJoints: [THREE.InstancedMesh, THREE.InstancedMesh];
  readonly gripMarkers: [THREE.Mesh, THREE.Mesh];

  private readonly rayGeom: THREE.BufferGeometry;
  private readonly rayMat: THREE.LineBasicMaterial;
  private readonly jointGeom: THREE.SphereGeometry;
  private readonly jointMat: THREE.MeshStandardMaterial;
  private readonly gripGeom: THREE.SphereGeometry;
  private readonly gripMat: THREE.MeshStandardMaterial;

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'xr_input_visuals';
    this.root.visible = false;

    const rayPositions = new Float32Array([0, 0, 0, 0, 0, -1]);
    this.rayGeom = new THREE.BufferGeometry();
    this.rayGeom.setAttribute('position', new THREE.BufferAttribute(rayPositions, 3));
    this.rayMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });

    const line0 = new THREE.Line(this.rayGeom, this.rayMat);
    line0.name = 'xr_ray_0';
    line0.scale.set(1, 1, 1.5);
    line0.visible = false;

    const line1 = new THREE.Line(this.rayGeom, this.rayMat);
    line1.name = 'xr_ray_1';
    line1.scale.set(1, 1, 1.5);
    line1.visible = false;
    this.rayLines = [line0, line1];

    this.jointGeom = new THREE.SphereGeometry(0.0075, 8, 6);
    this.jointMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.35,
      metalness: 0.2,
    });

    const zeroMat4 = new THREE.Matrix4().makeScale(0, 0, 0);
    const joints0 = new THREE.InstancedMesh(
      this.jointGeom,
      this.jointMat,
      HAND_JOINT_NAMES.length,
    );
    joints0.name = 'xr_hand_joints_0';
    joints0.visible = false;
    joints0.frustumCulled = false;

    const joints1 = new THREE.InstancedMesh(
      this.jointGeom,
      this.jointMat,
      HAND_JOINT_NAMES.length,
    );
    joints1.name = 'xr_hand_joints_1';
    joints1.visible = false;
    joints1.frustumCulled = false;

    for (let j = 0; j < HAND_JOINT_NAMES.length; j++) {
      joints0.setMatrixAt(j, zeroMat4);
      joints1.setMatrixAt(j, zeroMat4);
    }
    joints0.instanceMatrix.needsUpdate = true;
    joints1.instanceMatrix.needsUpdate = true;
    this.handJoints = [joints0, joints1];
    this.root.add(joints0, joints1);

    this.gripGeom = new THREE.SphereGeometry(0.016, 10, 8);
    this.gripMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.4,
      metalness: 0.3,
    });
    const grip0 = new THREE.Mesh(this.gripGeom, this.gripMat);
    grip0.name = 'xr_grip_marker_0';
    grip0.visible = false;

    const grip1 = new THREE.Mesh(this.gripGeom, this.gripMat);
    grip1.name = 'xr_grip_marker_1';
    grip1.visible = false;
    this.gripMarkers = [grip0, grip1];
  }

  dispose(): void {
    this.handJoints[0].dispose();
    this.handJoints[1].dispose();
    this.rayGeom.dispose();
    this.rayMat.dispose();
    this.jointGeom.dispose();
    this.jointMat.dispose();
    this.gripGeom.dispose();
    this.gripMat.dispose();
  }
}

interface SlotState {
  readonly index: 0 | 1;
  readonly controller: THREE.XRTargetRaySpace;
  readonly grip: THREE.XRGripSpace;
  readonly hand: THREE.XRHandSpace;
  readonly pinch: PinchDetector;
  readonly handInput: XrHandInput;
  connected: boolean;
  handedness: 'left' | 'right';
  isHand: boolean;
  squeezeHeld: boolean;
  selectHeld: boolean;
  consoleCapture: boolean;
  grabLatched: boolean;
  hoveringConsole: boolean;
  readonly onConnected: (event: { data: XRInputSource }) => void;
  readonly onDisconnected: () => void;
  readonly onSelectStart: () => void;
  readonly onSelectEnd: () => void;
  readonly onSqueezeStart: () => void;
  readonly onSqueezeEnd: () => void;
}

/**
 * Coordinates Meta Quest 3 Touch Plus controllers & Hand Tracking with the 3D VR console
 * and 1-hand / 2-hand motor manipulation.
 */
export class XrRigController {
  readonly visuals: XrInputVisuals;
  private readonly motorRoot: THREE.Group;
  private readonly vrConsole: VrControlConsole;
  private readonly sceneController: MotorSceneController;
  private readonly grabController = new GrabScaleController();
  private readonly slots: [SlotState, SlotState];

  // Saved desktop motorRoot transform restored on session end
  private readonly savedPos = new THREE.Vector3();
  private readonly savedQuat = new THREE.Quaternion();
  private readonly savedScale = new THREE.Vector3(1, 1, 1);

  // Pre-allocated zero-alloc working instances
  private readonly raycaster = new THREE.Raycaster();
  private readonly rayOrigin = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly rayHits: THREE.Intersection[] = [];
  private readonly uvScratch = new THREE.Vector2();
  private readonly hoverUvScratch = new THREE.Vector2();
  private readonly thumbPos = new THREE.Vector3();
  private readonly indexPos = new THREE.Vector3();
  private readonly dummyScale = new THREE.Vector3();
  private readonly zeroScaleMat4 = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    motorRoot: THREE.Group,
    vrConsole: VrControlConsole,
    sceneController: MotorSceneController,
  ) {
    this.motorRoot = motorRoot;
    this.vrConsole = vrConsole;
    this.sceneController = sceneController;
    this.visuals = new XrInputVisuals();
    scene.add(this.visuals.root);

    const createSlot = (index: 0 | 1): SlotState => {
      const controller = renderer.xr.getController(index);
      const grip = renderer.xr.getControllerGrip(index);
      const hand = renderer.xr.getHand(index);

      controller.add(this.visuals.rayLines[index]);
      grip.add(this.visuals.gripMarkers[index]);
      scene.add(controller, grip, hand);

      const slot: SlotState = {
        index,
        controller,
        grip,
        hand,
        pinch: new PinchDetector(),
        handInput: createHandInput(),
        connected: false,
        handedness: index === 0 ? 'left' : 'right',
        isHand: false,
        squeezeHeld: false,
        selectHeld: false,
        consoleCapture: false,
        grabLatched: false,
        hoveringConsole: false,
        onConnected: (event: { data: XRInputSource }) => {
          slot.connected = true;
          slot.isHand = Boolean(event.data.hand);
          if (event.data.handedness === 'left' || event.data.handedness === 'right') {
            slot.handedness = event.data.handedness;
          }
        },
        onDisconnected: () => {
          slot.connected = false;
          slot.isHand = false;
          slot.squeezeHeld = false;
          slot.selectHeld = false;
          slot.consoleCapture = false;
          slot.grabLatched = false;
          slot.hoveringConsole = false;
          slot.pinch.reset();
          slot.handInput.isTracked = false;
          slot.handInput.isGrabbing = false;
          this.visuals.rayLines[index].visible = false;
          this.visuals.gripMarkers[index].visible = false;
          this.visuals.handJoints[index].visible = false;
        },
        onSelectStart: () => {
          slot.selectHeld = true;
          if (this.intersectConsole(slot.controller, this.uvScratch)) {
            slot.consoleCapture = this.vrConsole.pointerDown(this.uvScratch);
          }
        },
        onSelectEnd: () => {
          slot.selectHeld = false;
          if (slot.consoleCapture) {
            this.vrConsole.pointerUp();
            slot.consoleCapture = false;
          }
        },
        onSqueezeStart: () => {
          slot.squeezeHeld = true;
        },
        onSqueezeEnd: () => {
          slot.squeezeHeld = false;
        },
      };

      controller.addEventListener('connected', slot.onConnected);
      controller.addEventListener('disconnected', slot.onDisconnected);
      controller.addEventListener('selectstart', slot.onSelectStart);
      controller.addEventListener('selectend', slot.onSelectEnd);
      controller.addEventListener('squeezestart', slot.onSqueezeStart);
      controller.addEventListener('squeezeend', slot.onSqueezeEnd);

      return slot;
    };

    this.slots = [createSlot(0), createSlot(1)];
  }

  onSessionStart(): void {
    this.savedPos.copy(this.motorRoot.position);
    this.savedQuat.copy(this.motorRoot.quaternion);
    this.savedScale.copy(this.motorRoot.scale);

    this.motorRoot.position.set(0, 1.05, -0.8);
    this.motorRoot.quaternion.identity();
    this.motorRoot.scale.setScalar(1);

    this.vrConsole.root.position.set(0, 0.95, -0.42);
    this.vrConsole.root.rotation.set(-0.65, 0, 0);
    this.vrConsole.root.visible = true;
    this.vrConsole.resetThrottle();

    this.sceneController.setWorkbenchVisible(false);
    this.visuals.root.visible = true;
    this.grabController.reset();
  }

  onSessionEnd(): void {
    this.motorRoot.position.copy(this.savedPos);
    this.motorRoot.quaternion.copy(this.savedQuat);
    this.motorRoot.scale.copy(this.savedScale);

    this.vrConsole.root.visible = false;
    this.visuals.root.visible = false;
    this.sceneController.setWorkbenchVisible(true);
    this.grabController.reset();

    for (let i = 0; i < 2; i++) {
      const s = this.slots[i]!;
      s.squeezeHeld = false;
      s.selectHeld = false;
      s.consoleCapture = false;
      s.grabLatched = false;
      s.hoveringConsole = false;
      s.pinch.reset();
      s.handInput.isTracked = false;
      s.handInput.isGrabbing = false;
      this.visuals.rayLines[i]!.visible = false;
      this.visuals.gripMarkers[i]!.visible = false;
      this.visuals.handJoints[i]!.visible = false;
    }
  }

  update(_realDtS: number): void {
    // @per-frame-begin
    let consoleHoverFound = false;

    for (let i = 0; i < 2; i++) {
      const slot = this.slots[i]!;
      const rayLine = this.visuals.rayLines[i]!;
      const gripMarker = this.visuals.gripMarkers[i]!;
      const jointInst = this.visuals.handJoints[i]!;

      if (!slot.connected) {
        rayLine.visible = false;
        gripMarker.visible = false;
        jointInst.visible = false;
        slot.handInput.isTracked = false;
        slot.handInput.isGrabbing = false;
        continue;
      }

      // 1. Raycast controller/hand ray against 3D VR console
      rayLine.visible = slot.controller.visible;
      const hitDist = this.intersectConsole(slot.controller, this.uvScratch);
      if (hitDist !== null) {
        rayLine.scale.set(1, 1, hitDist);
        slot.hoveringConsole = true;
        if (!consoleHoverFound) {
          this.hoverUvScratch.copy(this.uvScratch);
          consoleHoverFound = true;
        }
        if (slot.selectHeld && slot.consoleCapture) {
          this.vrConsole.pointerDrag(this.uvScratch);
        }
      } else {
        rayLine.scale.set(1, 1, 1.5);
        slot.hoveringConsole = false;
      }

      // 2. Grab pose & intent from Hand Tracking or Touch Plus controller
      if (slot.isHand) {
        gripMarker.visible = false;
        const thumbJoint = slot.hand.joints['thumb-tip'];
        const indexJoint = slot.hand.joints['index-finger-tip'];
        const wristJoint = slot.hand.joints['wrist'];
        const handTracked =
          slot.hand.visible &&
          thumbJoint !== undefined &&
          thumbJoint.visible &&
          indexJoint !== undefined &&
          indexJoint.visible &&
          wristJoint !== undefined &&
          wristJoint.visible;

        slot.handInput.isTracked = handTracked;

        if (handTracked) {
          thumbJoint.updateWorldMatrix(true, false);
          indexJoint.updateWorldMatrix(true, false);
          this.thumbPos.setFromMatrixPosition(thumbJoint.matrixWorld);
          this.indexPos.setFromMatrixPosition(indexJoint.matrixWorld);
          slot.handInput.position
            .addVectors(this.thumbPos, this.indexPos)
            .multiplyScalar(0.5);
          wristJoint.getWorldQuaternion(slot.handInput.quaternion);

          const pinchDistM = this.thumbPos.distanceTo(this.indexPos);
          slot.pinch.update(pinchDistM);

          jointInst.visible = true;
          for (let j = 0; j < HAND_JOINT_NAMES.length; j++) {
            const jSpace = slot.hand.joints[HAND_JOINT_NAMES[j]!];
            if (jSpace && jSpace.visible) {
              jSpace.updateWorldMatrix(true, false);
              if (isFiniteMatrix4(jSpace.matrixWorld)) {
                jointInst.setMatrixAt(j, jSpace.matrixWorld);
              } else {
                jointInst.setMatrixAt(j, this.zeroScaleMat4);
              }
            } else {
              jointInst.setMatrixAt(j, this.zeroScaleMat4);
            }
          }
          jointInst.instanceMatrix.needsUpdate = true;
        } else {
          slot.pinch.update(null);
          jointInst.visible = false;
        }

        const wantGrab =
          slot.pinch.isPinching &&
          !slot.consoleCapture &&
          (slot.grabLatched || !slot.hoveringConsole);
        if (wantGrab && !slot.grabLatched && handTracked) {
          const reach = GRAB_REACH_BASE_M + GRAB_REACH_SCALE_M * this.motorRoot.scale.x;
          if (slot.handInput.position.distanceTo(this.motorRoot.position) <= reach) {
            slot.grabLatched = true;
          }
        } else if (!wantGrab || !handTracked) {
          slot.grabLatched = false;
        }
        slot.handInput.isGrabbing = slot.grabLatched;
      } else {
        jointInst.visible = false;
        slot.pinch.reset();
        const ctrlTracked = slot.grip.visible;
        slot.handInput.isTracked = ctrlTracked;
        gripMarker.visible = ctrlTracked;

        if (ctrlTracked) {
          slot.grip.updateWorldMatrix(true, false);
          if (isFiniteMatrix4(slot.grip.matrixWorld)) {
            slot.grip.matrixWorld.decompose(
              slot.handInput.position,
              slot.handInput.quaternion,
              this.dummyScale,
            );
          } else {
            slot.handInput.isTracked = false;
          }
        }

        const wantGrab = slot.squeezeHeld;
        if (wantGrab && !slot.grabLatched && ctrlTracked) {
          const reach = GRAB_REACH_BASE_M + GRAB_REACH_SCALE_M * this.motorRoot.scale.x;
          if (slot.handInput.position.distanceTo(this.motorRoot.position) <= reach) {
            slot.grabLatched = true;
          }
        } else if (!wantGrab || !ctrlTracked) {
          slot.grabLatched = false;
        }
        slot.handInput.isGrabbing = slot.grabLatched;
      }
    }

    this.vrConsole.hover(consoleHoverFound ? this.hoverUvScratch : null);

    // Map slots to left / right hand inputs
    const s0 = this.slots[0];
    const s1 = this.slots[1];
    let leftInput = s0.handInput;
    let rightInput = s1.handInput;
    if (s0.handedness === 'right' && s1.handedness === 'left') {
      leftInput = s1.handInput;
      rightInput = s0.handInput;
    } else if (s0.handedness === 'right' && !s1.connected) {
      rightInput = s0.handInput;
      leftInput = s1.handInput;
    } else if (s1.handedness === 'left' && !s0.connected) {
      leftInput = s1.handInput;
      rightInput = s0.handInput;
    }

    this.grabController.update(leftInput, rightInput, this.motorRoot);
    // @per-frame-end
  }

  dispose(): void {
    for (let i = 0; i < 2; i++) {
      const slot = this.slots[i]!;
      slot.controller.removeEventListener('connected', slot.onConnected);
      slot.controller.removeEventListener('disconnected', slot.onDisconnected);
      slot.controller.removeEventListener('selectstart', slot.onSelectStart);
      slot.controller.removeEventListener('selectend', slot.onSelectEnd);
      slot.controller.removeEventListener('squeezestart', slot.onSqueezeStart);
      slot.controller.removeEventListener('squeezeend', slot.onSqueezeEnd);
      slot.controller.remove(this.visuals.rayLines[i]!);
      slot.grip.remove(this.visuals.gripMarkers[i]!);
      slot.controller.removeFromParent();
      slot.grip.removeFromParent();
      slot.hand.removeFromParent();
    }
    this.visuals.root.removeFromParent();
    this.visuals.dispose();
  }

  private intersectConsole(
    controller: THREE.XRTargetRaySpace,
    uvOut: THREE.Vector2,
  ): number | null {
    if (!this.vrConsole.root.visible || !controller.visible) {
      return null;
    }
    controller.updateWorldMatrix(true, false);
    this.rayOrigin.setFromMatrixPosition(controller.matrixWorld);
    this.rayDir.set(0, 0, -1).transformDirection(controller.matrixWorld).normalize();
    this.raycaster.set(this.rayOrigin, this.rayDir);
    this.raycaster.near = 0.01;
    this.raycaster.far = 3.0;

    this.rayHits.length = 0;
    this.raycaster.intersectObject(this.vrConsole.panelMesh, false, this.rayHits);
    if (this.rayHits.length === 0) {
      return null;
    }
    const hit = this.rayHits[0]!;
    if (!hit.uv) {
      return null;
    }
    uvOut.copy(hit.uv);
    return hit.distance;
  }
}
