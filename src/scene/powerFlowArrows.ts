import * as THREE from 'three';
import type { MotorTelemetryState } from '../contracts/MotorState';
import { MOTOR_PARTS_CATALOG } from './motorPartsCatalog';

const _elecInColor = new THREE.Color(0xf59e0b);
const _regenColor = new THREE.Color(0x22d3ee);
const _resistorColor = new THREE.Color(0xf97316);
const _airGapColor = new THREE.Color(0xa855f7);
const _mechMotoringColor = new THREE.Color(0x10b981);
const _mechBrakingColor = new THREE.Color(0xf43f5e);

interface FlowArrowNode {
  readonly group: THREE.Group;
  readonly material: THREE.MeshStandardMaterial;
}

/**
 * 3D directional power-flow arrows for stator terminal P_1, air-gap P_delta, and shaft P_mech_net.
 * Zero heap allocations inside update().
 */
export class PowerFlowArrows {
  readonly root: THREE.Group;
  private readonly elecArrow: FlowArrowNode;
  private readonly airGapArrow: FlowArrowNode;
  private readonly shaftArrow: FlowArrowNode;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'power_flow_arrows';

    const shaftGeom = new THREE.CylinderGeometry(0.0045, 0.0045, 0.055, 10);
    shaftGeom.rotateZ(-Math.PI / 2);
    shaftGeom.translate(0.0275, 0, 0);
    const headGeom = new THREE.ConeGeometry(0.011, 0.022, 12);
    headGeom.rotateZ(-Math.PI / 2);
    headGeom.translate(0.066, 0, 0);
    this.geometries.push(shaftGeom, headGeom);

    const buildArrow = (name: string): FlowArrowNode => {
      const group = new THREE.Group();
      group.name = name;
      const material = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.2,
      });
      this.materials.push(material);
      group.add(new THREE.Mesh(shaftGeom, material), new THREE.Mesh(headGeom, material));
      this.root.add(group);
      return { group, material };
    };

    this.elecArrow = buildArrow('flow_arrow_p1');
    this.airGapArrow = buildArrow('flow_arrow_p_delta');
    this.shaftArrow = buildArrow('flow_arrow_p_mech');
  }

  update(telemetry: MotorTelemetryState, explodeFactor: number, visible: boolean): void {
    // @per-frame-begin
    this.root.visible = visible;
    if (!visible) {
      return;
    }

    // 1. Electrical P_1 arrow near terminal box (points -Y into stator when P_1 > 0, +Y out when P_1 < 0)
    const p1Abs = Math.abs(telemetry.electricalInputPowerW);
    if (p1Abs > 5) {
      this.elecArrow.group.visible = true;
      const scale = 0.55 + 0.75 * Math.min(1, p1Abs / 4500);
      this.elecArrow.group.position.set(0, 0.24 + 0.37 * explodeFactor, 0);
      this.elecArrow.group.rotation.set(0, 0, telemetry.electricalInputPowerW >= 0 ? -Math.PI / 2 : Math.PI / 2);
      this.elecArrow.group.scale.set(scale, 0.9, 0.9);
      const color =
        telemetry.electricalInputPowerW >= 0
          ? _elecInColor
          : telemetry.regenDissipationMode === 'AFE_REGEN'
            ? _regenColor
            : _resistorColor;
      this.elecArrow.material.color.copy(color);
      this.elecArrow.material.emissive.copy(color);
    } else {
      this.elecArrow.group.visible = false;
    }

    // 2. Air-gap power P_delta arrow above core (+X stator->rotor or -X rotor->stator)
    const pDeltaAbs = Math.abs(telemetry.airGapPowerW);
    if (pDeltaAbs > 5) {
      this.airGapArrow.group.visible = true;
      const scale = 0.55 + 0.75 * Math.min(1, pDeltaAbs / 4200);
      this.airGapArrow.group.position.set(0.06 * explodeFactor, 0.088, 0.088);
      this.airGapArrow.group.rotation.set(0, telemetry.airGapPowerW >= 0 ? 0 : Math.PI, 0);
      this.airGapArrow.group.scale.set(scale, 0.85, 0.85);
      this.airGapArrow.material.color.copy(_airGapColor);
      this.airGapArrow.material.emissive.copy(_airGapColor);
    } else {
      this.airGapArrow.group.visible = false;
    }

    // 3. Mechanical shaft net power arrow at drive end (+X)
    const pMechAbs = Math.abs(telemetry.netMechanicalPowerW);
    if (pMechAbs > 5) {
      this.shaftArrow.group.visible = true;
      const scale = 0.55 + 0.75 * Math.min(1, pMechAbs / 4000);
      const xBase = 0.24 + MOTOR_PARTS_CATALOG.shaft.explodeOffset[0] * explodeFactor;
      const outDir = telemetry.netMechanicalPowerW >= 0;
      this.shaftArrow.group.position.set(outDir ? xBase : xBase + 0.09, 0.042, 0);
      this.shaftArrow.group.rotation.set(0, outDir ? 0 : Math.PI, 0);
      this.shaftArrow.group.scale.set(scale, 0.9, 0.9);
      const mechColor = outDir ? _mechMotoringColor : _mechBrakingColor;
      this.shaftArrow.material.color.copy(mechColor);
      this.shaftArrow.material.emissive.copy(mechColor);
    } else {
      this.shaftArrow.group.visible = false;
    }
    // @per-frame-end
  }

  dispose(): void {
    for (const g of this.geometries) {
      g.dispose();
    }
    for (const m of this.materials) {
      m.dispose();
    }
  }
}
