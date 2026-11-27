import * as THREE from 'three';
import type { MotorTelemetryState } from '../contracts/MotorState';

/**
 * 3D spatial rotating magnetic field B_s visualization driven strictly by `thetaFieldRad`.
 * In DC_INJECTION mode, thetaFieldRad stays stationary, showing a static spatial pole axis.
 * Zero allocations inside update().
 */
export class MagneticFieldVisual {
  readonly root: THREE.Group;
  private readonly rotorFieldGroup: THREE.Group;
  private readonly arrowGroup: THREE.Group;
  private readonly guideRing: THREE.Mesh;
  private readonly poleMarkers: THREE.InstancedMesh;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'magnetic_field_bs';

    this.rotorFieldGroup = new THREE.Group();
    this.rotorFieldGroup.name = 'magnetic_field_spin';
    this.root.add(this.rotorFieldGroup);

    const ringGeom = new THREE.TorusGeometry(0.0565, 0.0012, 8, 48);
    ringGeom.rotateY(Math.PI / 2);
    this.geometries.push(ringGeom);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
    });
    this.materials.push(ringMat);

    this.guideRing = new THREE.Mesh(ringGeom, ringMat);
    this.root.add(this.guideRing);

    // Spatial B_s arrow pointing radially in YZ plane (rotated around X by thetaFieldRad)
    this.arrowGroup = new THREE.Group();
    this.rotorFieldGroup.add(this.arrowGroup);

    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.2,
    });
    this.materials.push(arrowMat);

    const shaftGeom = new THREE.CylinderGeometry(0.0028, 0.0028, 0.044, 10);
    shaftGeom.translate(0, 0.022, 0);
    this.geometries.push(shaftGeom);
    const shaftMesh = new THREE.Mesh(shaftGeom, arrowMat);

    const headGeom = new THREE.ConeGeometry(0.0072, 0.016, 12);
    headGeom.translate(0, 0.052, 0);
    this.geometries.push(headGeom);
    const headMesh = new THREE.Mesh(headGeom, arrowMat);

    this.arrowGroup.add(shaftMesh, headMesh);

    // 4-pole markers (p = 2): 2 North (red) + 2 South (blue)
    const poleGeom = new THREE.BoxGeometry(0.138, 0.004, 0.014);
    this.geometries.push(poleGeom);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
    });
    this.materials.push(poleMat);

    this.poleMarkers = new THREE.InstancedMesh(poleGeom, poleMat, 4);
    const dummy = new THREE.Object3D();
    const nColor = new THREE.Color(0xef4444);
    const sColor = new THREE.Color(0x3b82f6);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const r = 0.055;
      dummy.position.set(0, Math.sin(angle) * r, Math.cos(angle) * r);
      dummy.rotation.set(angle, 0, 0);
      dummy.updateMatrix();
      this.poleMarkers.setMatrixAt(i, dummy.matrix);
      this.poleMarkers.setColorAt(i, i % 2 === 0 ? nColor : sColor);
    }
    this.poleMarkers.instanceMatrix.needsUpdate = true;
    if (this.poleMarkers.instanceColor) {
      this.poleMarkers.instanceColor.needsUpdate = true;
    }
    this.rotorFieldGroup.add(this.poleMarkers);
  }

  update(telemetry: MotorTelemetryState, statorCoreOffsetX: number, visible: boolean): void {
    // @per-frame-begin
    const flux = Math.min(1.25, Math.max(0, telemetry.airGapFluxRatio));
    const active = visible && flux >= 0.02;
    this.root.visible = active;
    if (!active) {
      return;
    }

    this.root.position.set(statorCoreOffsetX, 0, 0);
    this.rotorFieldGroup.rotation.x = telemetry.thetaFieldRad;
    this.arrowGroup.scale.set(1, Math.max(0.25, flux), 1);
    // @per-frame-end
  }

  dispose(): void {
    this.poleMarkers.dispose();
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
  }
}
