import * as THREE from 'three';
import { MOTOR_PART_IDS, type MotorPartId } from '../contracts/MotorState';
import { MagneticFieldVisual } from './magneticFieldVisual';
import { buildMotorAssemblyRig } from './motorGeometryBuilder';
import { MOTOR_PARTS_CATALOG } from './motorPartsCatalog';
import { PowerFlowArrows } from './powerFlowArrows';

export const QUEST3_MAX_DRAW_CALLS = 150;
export const QUEST3_MAX_TRIANGLES = 400_000;

export interface PartBudgetMetrics {
  readonly drawCalls: number;
  readonly triangles: number;
}

export interface SceneBudgetReport {
  readonly totalDrawCalls: number;
  readonly totalTriangles: number;
  readonly instancedDrawCalls: number;
  readonly regularDrawCalls: number;
  readonly withinDrawCallBudget: boolean;
  readonly withinTriangleBudget: boolean;
  readonly byPart: Readonly<Record<MotorPartId, PartBudgetMetrics>>;
}

function countGeometryTriangles(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) {
    return index.count / 3;
  }
  const pos = geometry.getAttribute('position');
  return pos ? pos.count / 3 : 0;
}

/**
 * Traverses a Three.js object graph and computes exact visible draw call & triangle counts
 * (multiplying InstancedMesh geometry triangles by instance `.count`).
 */
export function auditSceneBudget(root: THREE.Object3D): SceneBudgetReport {
  let totalDrawCalls = 0;
  let totalTriangles = 0;
  let instancedDrawCalls = 0;
  let regularDrawCalls = 0;

  const byPartMutable: Record<MotorPartId, { drawCalls: number; triangles: number }> = {
    stator_frame: { drawCalls: 0, triangles: 0 },
    terminal_box: { drawCalls: 0, triangles: 0 },
    stator_core: { drawCalls: 0, triangles: 0 },
    stator_windings: { drawCalls: 0, triangles: 0 },
    rotor_assembly: { drawCalls: 0, triangles: 0 },
    rotor_cage: { drawCalls: 0, triangles: 0 },
    shaft: { drawCalls: 0, triangles: 0 },
    end_shield_front: { drawCalls: 0, triangles: 0 },
    end_shield_rear: { drawCalls: 0, triangles: 0 },
    bearing_front: { drawCalls: 0, triangles: 0 },
    bearing_rear: { drawCalls: 0, triangles: 0 },
    cooling_fan: { drawCalls: 0, triangles: 0 },
    fan_cover: { drawCalls: 0, triangles: 0 },
  };

  root.traverseVisible((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      const tris = countGeometryTriangles(obj.geometry) * obj.count;
      totalDrawCalls += 1;
      instancedDrawCalls += 1;
      totalTriangles += tris;
      const partId = obj.userData['partId'] as MotorPartId | undefined;
      if (partId && byPartMutable[partId]) {
        byPartMutable[partId].drawCalls += 1;
        byPartMutable[partId].triangles += tris;
      }
    } else if (obj instanceof THREE.Mesh) {
      const tris = countGeometryTriangles(obj.geometry);
      totalDrawCalls += 1;
      regularDrawCalls += 1;
      totalTriangles += tris;
      const partId = obj.userData['partId'] as MotorPartId | undefined;
      if (partId && byPartMutable[partId]) {
        byPartMutable[partId].drawCalls += 1;
        byPartMutable[partId].triangles += tris;
      }
    } else if (obj instanceof THREE.Line || obj instanceof THREE.Points) {
      totalDrawCalls += 1;
      regularDrawCalls += 1;
    }
  });

  const byPart = Object.fromEntries(
    MOTOR_PART_IDS.map((id) => [id, byPartMutable[id]]),
  ) as Record<MotorPartId, PartBudgetMetrics>;

  return {
    totalDrawCalls,
    totalTriangles,
    instancedDrawCalls,
    regularDrawCalls,
    withinDrawCallBudget: totalDrawCalls < QUEST3_MAX_DRAW_CALLS,
    withinTriangleBudget: totalTriangles < QUEST3_MAX_TRIANGLES,
    byPart,
  };
}

/**
 * Headless helper constructing the complete motor assembly + magnetic field + power flow arrows
 * so budget audits can execute in Node without WebGL.
 */
export function buildAuditableMotorScene(explodeFactor = 1.0): THREE.Group {
  const sceneGroup = new THREE.Group();
  const rig = buildMotorAssemblyRig();
  const field = new MagneticFieldVisual();
  const flow = new PowerFlowArrows();

  for (const partId of MOTOR_PART_IDS) {
    const off = MOTOR_PARTS_CATALOG[partId].explodeOffset;
    rig.parts[partId].offsetGroup.position.set(
      off[0] * explodeFactor,
      off[1] * explodeFactor,
      off[2] * explodeFactor,
    );
  }
  sceneGroup.add(rig.root, field.root, flow.root);

  return sceneGroup;
}
