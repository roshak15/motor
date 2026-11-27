import * as THREE from 'three';

export const XR_SCALE_MIN = 0.25;
export const XR_SCALE_MAX = 3.5;
export const PINCH_ENGAGE_M = 0.02;
export const PINCH_RELEASE_M = 0.032;
export const MIN_TWO_HAND_SPAN_M = 0.02;

export interface XrHandInput {
  isGrabbing: boolean;
  isTracked: boolean;
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
}

export function createHandInput(): XrHandInput {
  return {
    isGrabbing: false,
    isTracked: false,
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
  };
}

export type GrabMode = 'IDLE' | 'ONE_HAND' | 'TWO_HAND';

function isFiniteVec3(v: THREE.Vector3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function isFiniteQuat(q: THREE.Quaternion): boolean {
  return (
    Number.isFinite(q.x) &&
    Number.isFinite(q.y) &&
    Number.isFinite(q.z) &&
    Number.isFinite(q.w) &&
    q.lengthSq() > 1e-12
  );
}

function isHandValid(hand: XrHandInput): boolean {
  return (
    hand.isTracked &&
    hand.isGrabbing &&
    isFiniteVec3(hand.position) &&
    isFiniteQuat(hand.quaternion)
  );
}

/**
 * Hysteresis-guarded pinch detector for WebXR hand tracking.
 * Engage < 20 mm, release > 32 mm, tracking loss -> released.
 */
export class PinchDetector {
  isPinching = false;

  update(distanceM: number | null): boolean {
    if (distanceM === null || !Number.isFinite(distanceM) || distanceM < 0) {
      this.isPinching = false;
      return false;
    }
    if (!this.isPinching && distanceM < PINCH_ENGAGE_M) {
      this.isPinching = true;
    } else if (this.isPinching && distanceM > PINCH_RELEASE_M) {
      this.isPinching = false;
    }
    return this.isPinching;
  }

  reset(): void {
    this.isPinching = false;
  }
}

/**
 * Zero-allocation 1-hand 6DoF grab/rotate and 2-hand midpoint scaling [0.25x, 3.5x]
 * with seamless re-anchoring when one hand drops out of tracking.
 */
export class GrabScaleController {
  private mode: GrabMode = 'IDLE';
  private activeHand: 'left' | 'right' | null = null;

  // One-hand anchor offsets in hand-local space
  private readonly oneHandPosOffset = new THREE.Vector3();
  private readonly oneHandRotOffset = new THREE.Quaternion();

  // Two-hand anchor snapshot
  private twoHandStartSpanM = 0.2;
  private twoHandStartScale = 1;
  private readonly twoHandStartMid = new THREE.Vector3();
  private readonly twoHandStartPos = new THREE.Vector3();
  private readonly twoHandStartQuat = new THREE.Quaternion();

  // Last known valid pose guard
  private readonly lastValidPos = new THREE.Vector3();
  private readonly lastValidQuat = new THREE.Quaternion();
  private readonly lastValidScale = new THREE.Vector3(1, 1, 1);
  private hasLastValid = false;

  // Scratch math objects (never allocated in update)
  private readonly scratchInvQ = new THREE.Quaternion();
  private readonly scratchVec = new THREE.Vector3();
  private readonly scratchMid = new THREE.Vector3();

  getMode(): GrabMode {
    return this.mode;
  }

  getActiveHand(): 'left' | 'right' | null {
    return this.activeHand;
  }

  reset(): void {
    this.mode = 'IDLE';
    this.activeHand = null;
    this.hasLastValid = false;
  }

  update(left: XrHandInput, right: XrHandInput, target: THREE.Object3D): void {
    // @per-frame-begin
    if (
      !this.hasLastValid &&
      isFiniteVec3(target.position) &&
      isFiniteQuat(target.quaternion) &&
      isFiniteVec3(target.scale) &&
      target.scale.x > 0
    ) {
      this.lastValidPos.copy(target.position);
      this.lastValidQuat.copy(target.quaternion);
      this.lastValidScale.copy(target.scale);
      this.hasLastValid = true;
    }

    const validL = isHandValid(left);
    const validR = isHandValid(right);

    let desiredMode: GrabMode = 'IDLE';
    let desiredHand: 'left' | 'right' | null = null;

    if (validL && validR) {
      const span = left.position.distanceTo(right.position);
      if (span >= MIN_TWO_HAND_SPAN_M && Number.isFinite(span)) {
        desiredMode = 'TWO_HAND';
        desiredHand = null;
      } else {
        desiredMode = 'ONE_HAND';
        desiredHand = this.activeHand ?? 'left';
      }
    } else if (validL) {
      desiredMode = 'ONE_HAND';
      desiredHand = 'left';
    } else if (validR) {
      desiredMode = 'ONE_HAND';
      desiredHand = 'right';
    }

    const modeChanged = desiredMode !== this.mode || desiredHand !== this.activeHand;
    if (modeChanged) {
      this.mode = desiredMode;
      this.activeHand = desiredHand;
      if (desiredMode === 'ONE_HAND') {
        const hand = desiredHand === 'left' ? left : right;
        this.anchorOneHand(hand, target);
      } else if (desiredMode === 'TWO_HAND') {
        this.anchorTwoHand(left, right, target);
      }
    }

    if (this.mode === 'ONE_HAND') {
      const hand = this.activeHand === 'left' ? left : right;
      target.quaternion.copy(hand.quaternion).multiply(this.oneHandRotOffset).normalize();
      this.scratchVec.copy(this.oneHandPosOffset).applyQuaternion(hand.quaternion);
      target.position.copy(hand.position).add(this.scratchVec);
    } else if (this.mode === 'TWO_HAND') {
      const span = left.position.distanceTo(right.position);
      if (Number.isFinite(span) && this.twoHandStartSpanM > 1e-6) {
        const rawScale = this.twoHandStartScale * (span / this.twoHandStartSpanM);
        const clampedScale = Math.max(XR_SCALE_MIN, Math.min(XR_SCALE_MAX, rawScale));
        const ratio = clampedScale / this.twoHandStartScale;

        this.scratchMid.addVectors(left.position, right.position).multiplyScalar(0.5);
        this.scratchVec
          .subVectors(this.twoHandStartPos, this.twoHandStartMid)
          .multiplyScalar(ratio);

        target.position.copy(this.scratchMid).add(this.scratchVec);
        target.scale.setScalar(clampedScale);
        target.quaternion.copy(this.twoHandStartQuat);
      }
    }

    if (
      !isFiniteVec3(target.position) ||
      !isFiniteQuat(target.quaternion) ||
      !isFiniteVec3(target.scale) ||
      target.scale.x <= 0
    ) {
      if (this.hasLastValid) {
        target.position.copy(this.lastValidPos);
        target.quaternion.copy(this.lastValidQuat);
        target.scale.copy(this.lastValidScale);
      }
      this.mode = 'IDLE';
      this.activeHand = null;
    } else {
      this.lastValidPos.copy(target.position);
      this.lastValidQuat.copy(target.quaternion);
      this.lastValidScale.copy(target.scale);
      this.hasLastValid = true;
    }
    // @per-frame-end
  }

  private anchorOneHand(hand: XrHandInput, target: THREE.Object3D): void {
    this.scratchInvQ.copy(hand.quaternion).invert();
    this.oneHandPosOffset
      .subVectors(target.position, hand.position)
      .applyQuaternion(this.scratchInvQ);
    this.oneHandRotOffset.copy(this.scratchInvQ).multiply(target.quaternion).normalize();
  }

  private anchorTwoHand(left: XrHandInput, right: XrHandInput, target: THREE.Object3D): void {
    this.twoHandStartSpanM = Math.max(
      MIN_TWO_HAND_SPAN_M,
      left.position.distanceTo(right.position),
    );
    this.twoHandStartScale = Math.max(XR_SCALE_MIN, Math.min(XR_SCALE_MAX, target.scale.x));
    this.twoHandStartMid.addVectors(left.position, right.position).multiplyScalar(0.5);
    this.twoHandStartPos.copy(target.position);
    this.twoHandStartQuat.copy(target.quaternion);
  }
}
