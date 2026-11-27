import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  MOTOR_PART_IDS,
  type MotorPartId,
  type MotorTelemetryState,
} from '../contracts/MotorState';
import { MOTOR_PARTS_CATALOG } from './motorPartsCatalog';

interface HighlightableMaterialEntry {
  readonly material: THREE.MeshStandardMaterial;
  readonly baseEmissiveHex: number;
  readonly baseEmissiveIntensity: number;
}

export interface MotorPartRig {
  readonly id: MotorPartId;
  readonly offsetGroup: THREE.Group;
  readonly spinGroup: THREE.Group;
  readonly highlightMaterials: readonly HighlightableMaterialEntry[];
}

export interface MotorAssemblyRig {
  readonly root: THREE.Group;
  readonly parts: Readonly<Record<MotorPartId, MotorPartRig>>;
  updateFromTelemetry(
    telemetry: MotorTelemetryState,
    explodeFactor: number,
    selectedPartId: MotorPartId | null,
  ): void;
  dispose(): void;
}

const CAGE_BAR_COUNT = 28;
const STATOR_TEETH_COUNT = 36;
const WINDING_COILS_PER_PHASE = 12;
const POLE_PAIRS = 2;

const _scratchColor = new THREE.Color();
const _barIdleColor = new THREE.Color(0x94a3b8);
const _barPosColor = new THREE.Color(0xf97316);
const _barNegColor = new THREE.Color(0x38bdf8);
const _highlightColor = new THREE.Color(0x38bdf8);
const _phaseBaseColor = new THREE.Color(0xb45309);
const _phasePosEmissive = new THREE.Color(0xf59e0b);
const _phaseNegEmissive = new THREE.Color(0x0ea5e9);

function tagPartHierarchy(object: THREE.Object3D, partId: MotorPartId): void {
  object.name = partId;
  object.userData['partId'] = partId;
  object.traverse((child) => {
    if (!child.name) {
      child.name = partId;
    }
    child.userData['partId'] = partId;
  });
}

function createTerminalPlateTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cols = [56, 128, 200];
  const topLabels = ['W2', 'U2', 'V2'];
  const bottomLabels = ['U1', 'V1', 'W1'];
  for (let i = 0; i < 3; i++) {
    ctx.fillText(topLabels[i]!, cols[i]!, 32);
    ctx.fillText(bottomLabels[i]!, cols[i]!, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a hollow cylindrical ring along the X axis using LatheGeometry
 * (rotated around Z by -90 deg so the lathe Y axis aligns with +X).
 */
function createHollowCylinderX(
  innerR: number,
  outerR: number,
  length: number,
  radialSegments = 36,
): THREE.BufferGeometry {
  const half = length * 0.5;
  const pts = [
    new THREE.Vector2(innerR, -half),
    new THREE.Vector2(outerR, -half),
    new THREE.Vector2(outerR, half),
    new THREE.Vector2(innerR, half),
    new THREE.Vector2(innerR, -half),
  ];
  const geom = new THREE.LatheGeometry(pts, radialSegments);
  geom.rotateZ(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a clean, watertight 5-section stepped shaft coaxial with the X axis (y = 0, z = 0)
 * using distinct cylindrical segments, radial step shoulders, and end chamfers so vertex
 * normals stay crisp across shoulders without smudged Lathe corner averaging.
 */
function createSteppedShaftGeometry(radialSegments = 28): THREE.BufferGeometry {
  const segments: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    segments.push(g);
    return g;
  };

  // 0. Rear end face & chamfer (inside fan_cover rear wall at x = -0.194)
  push(new THREE.CircleGeometry(0.0095, radialSegments))
    .rotateY(-Math.PI / 2)
    .translate(-0.172, 0, 0);
  push(new THREE.CylinderGeometry(0.011, 0.0095, 0.002, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(-0.171, 0, 0);

  // 1. Rear cooling_fan hub stub (r = 0.011 matches fan hub bore)
  push(new THREE.CylinderGeometry(0.011, 0.011, 0.034, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(-0.153, 0, 0);
  push(new THREE.RingGeometry(0.011, 0.0142, radialSegments, 1))
    .rotateY(-Math.PI / 2)
    .translate(-0.136, 0, 0);

  // 2. Rear bearing seat (r = 0.0142 matches bearing_rear inner race bore)
  push(new THREE.CylinderGeometry(0.0142, 0.0142, 0.058, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(-0.107, 0, 0);
  push(new THREE.RingGeometry(0.0142, 0.016, radialSegments, 1))
    .rotateY(-Math.PI / 2)
    .translate(-0.078, 0, 0);

  // 3. Central rotor_assembly seat (r = 0.016 matches rotor core bore)
  push(new THREE.CylinderGeometry(0.016, 0.016, 0.156, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2);
  push(new THREE.RingGeometry(0.0142, 0.016, radialSegments, 1))
    .rotateY(Math.PI / 2)
    .translate(0.078, 0, 0);

  // 4. Front bearing seat (r = 0.0142 matches bearing_front inner race bore)
  push(new THREE.CylinderGeometry(0.0142, 0.0142, 0.066, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(0.111, 0, 0);
  push(new THREE.RingGeometry(0.012, 0.0142, radialSegments, 1))
    .rotateY(Math.PI / 2)
    .translate(0.144, 0, 0);

  // 5. Stepped-down DE drive-end output stub (r = 0.012) + front chamfer & end cap
  push(new THREE.CylinderGeometry(0.012, 0.012, 0.084, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(0.186, 0, 0);
  push(new THREE.CylinderGeometry(0.0095, 0.012, 0.003, radialSegments, 1, true))
    .rotateZ(-Math.PI / 2)
    .translate(0.2295, 0, 0);
  push(new THREE.CircleGeometry(0.0095, radialSegments))
    .rotateY(Math.PI / 2)
    .translate(0.231, 0, 0);

  const merged = mergeGeometries(segments, false);
  for (const s of segments) {
    s.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge stepped shaft geometry.');
  }
  return merged;
}

export function buildMotorAssemblyRig(): MotorAssemblyRig {
  const root = new THREE.Group();
  root.name = 'induction_motor_root';

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  const partsBuilder: Partial<Record<MotorPartId, MotorPartRig>> = {};

  const createPartContainer = (
    partId: MotorPartId,
    highlightMaterials: HighlightableMaterialEntry[],
  ): { offsetGroup: THREE.Group; spinGroup: THREE.Group } => {
    const offsetGroup = new THREE.Group();
    offsetGroup.name = `${partId}_offset`;
    offsetGroup.userData['partId'] = partId;

    const spinGroup = new THREE.Group();
    spinGroup.name = `${partId}_spin`;
    spinGroup.userData['partId'] = partId;

    offsetGroup.add(spinGroup);
    root.add(offsetGroup);

    partsBuilder[partId] = {
      id: partId,
      offsetGroup,
      spinGroup,
      highlightMaterials,
    };

    return { offsetGroup, spinGroup };
  };

  const dummy = new THREE.Object3D();

  // 1. stator_frame (housing barrel + 26 cooling fins + 4 mounting feet)
  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b6378,
      metalness: 0.55,
      roughness: 0.42,
      transparent: false,
      opacity: 1,
    }),
  );
  const frameHighlight: HighlightableMaterialEntry[] = [
    { material: frameMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ];
  const frameRig = createPartContainer('stator_frame', frameHighlight);
  const barrelGeom = trackGeom(createHollowCylinderX(0.096, 0.11, 0.23, 36));
  const barrelMesh = new THREE.Mesh(barrelGeom, frameMat);
  frameRig.spinGroup.add(barrelMesh);

  // 20 radial cooling fins leaving space at top (+Y) for terminal box and bottom (-Y) for feet
  const finAngles: number[] = [];
  const totalFinSlots = 32;
  for (let i = 0; i < totalFinSlots; i++) {
    const angle = (i / totalFinSlots) * Math.PI * 2;
    const ny = Math.cos(angle);
    // Skip top sector where terminal_box sits (ny > 0.78) and bottom feet (ny < -0.84)
    if (ny > 0.78 || ny < -0.84) {
      continue;
    }
    finAngles.push(angle);
  }
  const finGeom = trackGeom(new THREE.BoxGeometry(0.215, 0.014, 0.0045));
  const finsInst = new THREE.InstancedMesh(finGeom, frameMat, finAngles.length);
  finAngles.forEach((angle, idx) => {
    const r = 0.116;
    dummy.position.set(0, Math.cos(angle) * r, Math.sin(angle) * r);
    dummy.rotation.set(angle, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    finsInst.setMatrixAt(idx, dummy.matrix);
  });
  finsInst.instanceMatrix.needsUpdate = true;
  frameRig.spinGroup.add(finsInst);

  // 4 mounting feet resting at y = -0.135
  const footGeom = trackGeom(new THREE.BoxGeometry(0.055, 0.022, 0.042));
  const feetInst = new THREE.InstancedMesh(footGeom, frameMat, 4);
  const footPositions: readonly [number, number, number][] = [
    [-0.075, -0.124, 0.088],
    [0.075, -0.124, 0.088],
    [-0.075, -0.124, -0.088],
    [0.075, -0.124, -0.088],
  ];
  footPositions.forEach(([x, y, z], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    feetInst.setMatrixAt(idx, dummy.matrix);
  });
  feetInst.instanceMatrix.needsUpdate = true;
  frameRig.spinGroup.add(feetInst);
  tagPartHierarchy(frameRig.offsetGroup, 'stator_frame');

  // 2. terminal_box (housing + insulator + 6 studs + label plate + Y/D live links)
  const termBoxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f5467,
      metalness: 0.5,
      roughness: 0.45,
    }),
  );
  const insulatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.05,
      roughness: 0.7,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      metalness: 0.85,
      roughness: 0.18,
    }),
  );
  const termHighlight: HighlightableMaterialEntry[] = [
    { material: termBoxMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ];
  const termRig = createPartContainer('terminal_box', termHighlight);

  // Open-top box tray for clear visibility of Y/D jumpers
  const trayBase = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.088, 0.024, 0.096)), termBoxMat);
  trayBase.position.set(0, 0.12, 0);
  termRig.spinGroup.add(trayBase);

  const rimGeom = trackGeom(new THREE.BoxGeometry(0.088, 0.022, 0.008));
  const rimFront = new THREE.Mesh(rimGeom, termBoxMat);
  rimFront.position.set(0, 0.141, 0.044);
  const rimBack = new THREE.Mesh(rimGeom, termBoxMat);
  rimBack.position.set(0, 0.141, -0.044);
  termRig.spinGroup.add(rimFront, rimBack);

  const insulMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.068, 0.01, 0.072)),
    insulatorMat,
  );
  insulMesh.position.set(0, 0.136, 0);
  termRig.spinGroup.add(insulMesh);

  const labelTex = createTerminalPlateTexture();
  if (labelTex) {
    texturesToDispose.push(labelTex);
  }
  const plateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: labelTex,
      roughness: 0.6,
      metalness: 0.1,
    }),
  );
  const plateMesh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.066, 0.042)), plateMat);
  plateMesh.rotation.x = -Math.PI / 2;
  plateMesh.position.set(0, 0.1415, 0);
  termRig.spinGroup.add(plateMesh);

  // 6 brass terminal studs: 3 columns along X (-0.019, 0, +0.019), 2 rows along Z (-0.017, +0.017)
  const studGeom = trackGeom(new THREE.CylinderGeometry(0.0052, 0.0052, 0.02, 12));
  const studsInst = new THREE.InstancedMesh(studGeom, brassMat, 6);
  const colXs = [-0.019, 0, 0.019];
  const rowZs = [-0.017, 0.017];
  let studIdx = 0;
  for (const z of rowZs) {
    for (const x of colXs) {
      dummy.position.set(x, 0.15, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      studsInst.setMatrixAt(studIdx++, dummy.matrix);
    }
  }
  studsInst.instanceMatrix.needsUpdate = true;
  termRig.spinGroup.add(studsInst);

  // Live brass jumper bars: DELTA = 3 bridges across Z; STAR = 2 bridges along X on top row
  const deltaLinkGeom = trackGeom(new THREE.BoxGeometry(0.0085, 0.0045, 0.042));
  const deltaLinksMesh = new THREE.InstancedMesh(deltaLinkGeom, brassMat, 3);
  colXs.forEach((x, idx) => {
    dummy.position.set(x, 0.154, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    deltaLinksMesh.setMatrixAt(idx, dummy.matrix);
  });
  deltaLinksMesh.instanceMatrix.needsUpdate = true;
  termRig.spinGroup.add(deltaLinksMesh);

  const starLinkGeom = trackGeom(new THREE.BoxGeometry(0.028, 0.0045, 0.0085));
  const starLinksMesh = new THREE.InstancedMesh(starLinkGeom, brassMat, 2);
  [-0.0095, 0.0095].forEach((xMid, idx) => {
    dummy.position.set(xMid, 0.154, rowZs[0]!);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    starLinksMesh.setMatrixAt(idx, dummy.matrix);
  });
  starLinksMesh.instanceMatrix.needsUpdate = true;
  starLinksMesh.visible = false;
  termRig.spinGroup.add(starLinksMesh);
  tagPartHierarchy(termRig.offsetGroup, 'terminal_box');

  // 3. stator_core (laminated silicon-steel stack + 36 stator teeth)
  const coreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.48,
    }),
  );
  const coreRig = createPartContainer('stator_core', [
    { material: coreMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);
  const statorStackMesh = new THREE.Mesh(
    trackGeom(createHollowCylinderX(0.068, 0.095, 0.15, 36)),
    coreMat,
  );
  coreRig.spinGroup.add(statorStackMesh);

  const toothGeom = trackGeom(new THREE.BoxGeometry(0.148, 0.012, 0.0048));
  const teethInst = new THREE.InstancedMesh(toothGeom, coreMat, STATOR_TEETH_COUNT);
  for (let i = 0; i < STATOR_TEETH_COUNT; i++) {
    const angle = (i / STATOR_TEETH_COUNT) * Math.PI * 2;
    const r = 0.062;
    dummy.position.set(0, Math.cos(angle) * r, Math.sin(angle) * r);
    dummy.rotation.set(angle, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    teethInst.setMatrixAt(i, dummy.matrix);
  }
  teethInst.instanceMatrix.needsUpdate = true;
  coreRig.spinGroup.add(teethInst);
  tagPartHierarchy(coreRig.offsetGroup, 'stator_core');

  // 4. stator_windings (3 InstancedMeshes for phase U, V, W with dynamic current color)
  const phaseMaterials = [0, 1, 2].map(() =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb45309,
        metalness: 0.78,
        roughness: 0.28,
        emissive: 0x000000,
        emissiveIntensity: 0,
      }),
    ),
  );
  const windingsRig = createPartContainer(
    'stator_windings',
    phaseMaterials.map((material) => ({
      material,
      baseEmissiveHex: 0x000000,
      baseEmissiveIntensity: 0,
    })),
  );
  const slotBarGeom = trackGeom(new THREE.CylinderGeometry(0.0032, 0.0032, 0.168, 8));
  slotBarGeom.rotateZ(Math.PI / 2);
  const endLoopGeom = trackGeom(new THREE.TorusGeometry(0.014, 0.0032, 6, 12, Math.PI));

  for (let phase = 0; phase < 3; phase++) {
    const phaseBarInst = new THREE.InstancedMesh(
      slotBarGeom,
      phaseMaterials[phase]!,
      WINDING_COILS_PER_PHASE,
    );
    const phaseLoopInst = new THREE.InstancedMesh(
      endLoopGeom,
      phaseMaterials[phase]!,
      WINDING_COILS_PER_PHASE * 2,
    );

    for (let c = 0; c < WINDING_COILS_PER_PHASE; c++) {
      const slotIndex = phase * 3 + Math.floor(c / 3) * 9 + (c % 3);
      const angle = (slotIndex / STATOR_TEETH_COUNT) * Math.PI * 2;
      const r = 0.0625;
      dummy.position.set(0, Math.cos(angle) * r, Math.sin(angle) * r);
      dummy.rotation.set(angle, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      phaseBarInst.setMatrixAt(c, dummy.matrix);

      // Front and rear end-winding loops
      const loopR = 0.067;
      dummy.position.set(0.084, Math.cos(angle) * loopR, Math.sin(angle) * loopR);
      dummy.rotation.set(angle, Math.PI / 2, 0);
      dummy.updateMatrix();
      phaseLoopInst.setMatrixAt(c * 2, dummy.matrix);

      dummy.position.set(-0.084, Math.cos(angle) * loopR, Math.sin(angle) * loopR);
      dummy.rotation.set(angle, -Math.PI / 2, 0);
      dummy.updateMatrix();
      phaseLoopInst.setMatrixAt(c * 2 + 1, dummy.matrix);
    }
    phaseBarInst.instanceMatrix.needsUpdate = true;
    phaseLoopInst.instanceMatrix.needsUpdate = true;
    windingsRig.spinGroup.add(phaseBarInst, phaseLoopInst);
  }
  tagPartHierarchy(windingsRig.offsetGroup, 'stator_windings');

  // 5. rotor_assembly (laminated rotor core cylinder with shaft bore)
  const rotorCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.78,
      roughness: 0.42,
    }),
  );
  const rotorAsmRig = createPartContainer('rotor_assembly', [
    { material: rotorCoreMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);
  const rotorCoreMesh = new THREE.Mesh(
    trackGeom(createHollowCylinderX(0.016, 0.0535, 0.146, 36)),
    rotorCoreMat,
  );
  rotorAsmRig.spinGroup.add(rotorCoreMesh);
  tagPartHierarchy(rotorAsmRig.offsetGroup, 'rotor_assembly');

  // 6. rotor_cage (28 skewed bars + 2 short-circuit end-rings + 24 end-ring cooling vanes)
  const cageRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.28,
    }),
  );
  const cageBarsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.65,
      roughness: 0.3,
    }),
  );
  const cageRig = createPartContainer('rotor_cage', [
    { material: cageRingMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
    { material: cageBarsMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);

  const barGeom = trackGeom(new THREE.BoxGeometry(0.152, 0.0046, 0.0042));
  const cageBarsInst = new THREE.InstancedMesh(barGeom, cageBarsMat, CAGE_BAR_COUNT);
  const skewAngle = 0.2;
  for (let i = 0; i < CAGE_BAR_COUNT; i++) {
    const angle = (i / CAGE_BAR_COUNT) * Math.PI * 2;
    const r = 0.0525;
    dummy.position.set(0, Math.cos(angle) * r, Math.sin(angle) * r);
    // Skew tangent to rotor cylinder surface in right-handed +X convention (+Y -> +Z)
    dummy.rotation.set(angle, 0, 0);
    dummy.rotateY(skewAngle);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cageBarsInst.setMatrixAt(i, dummy.matrix);
    cageBarsInst.setColorAt(i, _barIdleColor);
  }
  cageBarsInst.instanceMatrix.needsUpdate = true;
  if (cageBarsInst.instanceColor) {
    cageBarsInst.instanceColor.needsUpdate = true;
  }
  cageRig.spinGroup.add(cageBarsInst);

  const endRingGeom = trackGeom(createHollowCylinderX(0.036, 0.0545, 0.012, 32));
  const endRingsInst = new THREE.InstancedMesh(endRingGeom, cageRingMat, 2);
  [-0.077, 0.077].forEach((x, idx) => {
    dummy.position.set(x, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    endRingsInst.setMatrixAt(idx, dummy.matrix);
  });
  endRingsInst.instanceMatrix.needsUpdate = true;
  cageRig.spinGroup.add(endRingsInst);

  const vaneGeom = trackGeom(new THREE.BoxGeometry(0.011, 0.012, 0.003));
  const vanesInst = new THREE.InstancedMesh(vaneGeom, cageRingMat, 24);
  for (let endIdx = 0; endIdx < 2; endIdx++) {
    const x = endIdx === 0 ? -0.087 : 0.087;
    for (let v = 0; v < 12; v++) {
      const angle = (v / 12) * Math.PI * 2;
      const r = 0.046;
      dummy.position.set(x, Math.cos(angle) * r, Math.sin(angle) * r);
      dummy.rotation.set(angle, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      vanesInst.setMatrixAt(endIdx * 12 + v, dummy.matrix);
    }
  }
  vanesInst.instanceMatrix.needsUpdate = true;
  cageRig.spinGroup.add(vanesInst);
  tagPartHierarchy(cageRig.offsetGroup, 'rotor_cage');

  // 7. shaft (bright brushed steel 5-section stepped shaft + tight brass key on DE output stub)
  const shaftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ef,
      metalness: 0.72,
      roughness: 0.2,
    }),
  );
  const keyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.8,
      roughness: 0.2,
    }),
  );
  const shaftRig = createPartContainer('shaft', [
    { material: shaftMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
    { material: keyMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);
  const shaftGeom = trackGeom(createSteppedShaftGeometry(28));
  shaftRig.spinGroup.add(new THREE.Mesh(shaftGeom, shaftMat));

  // Asymmetric tight brass key seated strictly on stepped-down DE output stub (r = 0.012, x in [0.144, 0.228])
  const keyMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.056, 0.0052, 0.0055)), keyMat);
  keyMesh.position.set(0.186, 0.0126, 0);
  shaftRig.spinGroup.add(keyMesh);
  tagPartHierarchy(shaftRig.offsetGroup, 'shaft');

  // 8 & 9. end_shield_front & end_shield_rear (shared geometry + bolt material)
  const sharedShieldGeom = trackGeom(createHollowCylinderX(0.032, 0.108, 0.018, 32));
  const sharedBossGeom = trackGeom(createHollowCylinderX(0.025, 0.036, 0.024, 24));
  const sharedBoltGeom = trackGeom(new THREE.CylinderGeometry(0.0038, 0.0038, 0.01, 6));
  sharedBoltGeom.rotateZ(Math.PI / 2);
  const sharedBoltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.28,
    }),
  );

  const buildEndShield = (partId: 'end_shield_front' | 'end_shield_rear', xSign: 1 | -1) => {
    const shieldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x52697e,
        metalness: 0.58,
        roughness: 0.38,
      }),
    );
    const rig = createPartContainer(partId, [
      { material: shieldMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
    ]);
    const xBase = xSign * 0.115;
    const shieldMesh = new THREE.Mesh(sharedShieldGeom, shieldMat);
    shieldMesh.position.set(xBase + xSign * 0.009, 0, 0);
    rig.spinGroup.add(shieldMesh);

    const bossMesh = new THREE.Mesh(sharedBossGeom, shieldMat);
    bossMesh.position.set(xBase + xSign * 0.014, 0, 0);
    rig.spinGroup.add(bossMesh);

    const boltsInst = new THREE.InstancedMesh(sharedBoltGeom, sharedBoltMat, 6);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const r = 0.092;
      dummy.position.set(xBase + xSign * 0.02, Math.cos(angle) * r, Math.sin(angle) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boltsInst.setMatrixAt(i, dummy.matrix);
    }
    boltsInst.instanceMatrix.needsUpdate = true;
    rig.spinGroup.add(boltsInst);
    tagPartHierarchy(rig.offsetGroup, partId);
  };
  buildEndShield('end_shield_front', 1);
  buildEndShield('end_shield_rear', -1);

  // 10 & 11. bearing_front & bearing_rear (shared geometry, outer race stationary, inner + balls spin)
  const sharedOuterRaceGeom = trackGeom(createHollowCylinderX(0.024, 0.028, 0.014, 24));
  const sharedInnerRaceGeom = trackGeom(createHollowCylinderX(0.0142, 0.018, 0.014, 24));
  const sharedBallGeom = trackGeom(new THREE.SphereGeometry(0.0036, 12, 10));

  const buildBearing = (partId: 'bearing_front' | 'bearing_rear', xCenter: number) => {
    const raceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbcc6d4,
        metalness: 0.75,
        roughness: 0.22,
      }),
    );
    const ballMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        metalness: 0.88,
        roughness: 0.12,
      }),
    );
    const rig = createPartContainer(partId, [
      { material: raceMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
      { material: ballMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
    ]);

    const outerRace = new THREE.Mesh(sharedOuterRaceGeom, raceMat);
    outerRace.position.set(xCenter, 0, 0);
    rig.offsetGroup.add(outerRace);

    const innerRace = new THREE.Mesh(sharedInnerRaceGeom, raceMat);
    innerRace.position.set(xCenter, 0, 0);
    rig.spinGroup.add(innerRace);

    const ballsInst = new THREE.InstancedMesh(sharedBallGeom, ballMat, 10);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const r = 0.021;
      dummy.position.set(xCenter, Math.cos(angle) * r, Math.sin(angle) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballsInst.setMatrixAt(i, dummy.matrix);
    }
    ballsInst.instanceMatrix.needsUpdate = true;
    rig.spinGroup.add(ballsInst);
    tagPartHierarchy(rig.offsetGroup, partId);
  };
  buildBearing('bearing_front', 0.126);
  buildBearing('bearing_rear', -0.126);

  // 12. cooling_fan (polyamide hub + 10 radial blades)
  const fanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.12,
      roughness: 0.62,
    }),
  );
  const fanRig = createPartContainer('cooling_fan', [
    { material: fanMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);
  const fanHub = new THREE.Mesh(trackGeom(createHollowCylinderX(0.011, 0.036, 0.024, 24)), fanMat);
  fanHub.position.set(-0.156, 0, 0);
  fanRig.spinGroup.add(fanHub);

  const bladeGeom = trackGeom(new THREE.BoxGeometry(0.022, 0.052, 0.003));
  const bladesInst = new THREE.InstancedMesh(bladeGeom, fanMat, 10);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const r = 0.062;
    dummy.position.set(-0.156, Math.cos(angle) * r, Math.sin(angle) * r);
    dummy.rotation.set(angle, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bladesInst.setMatrixAt(i, dummy.matrix);
  }
  bladesInst.instanceMatrix.needsUpdate = true;
  fanRig.spinGroup.add(bladesInst);
  tagPartHierarchy(fanRig.offsetGroup, 'cooling_fan');

  // 13. fan_cover (cowl + rear protective grille bars)
  const coverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d5e,
      metalness: 0.45,
      roughness: 0.45,
    }),
  );
  const coverRig = createPartContainer('fan_cover', [
    { material: coverMat, baseEmissiveHex: 0x000000, baseEmissiveIntensity: 0 },
  ]);
  const cowlProfile = [
    new THREE.Vector2(0.106, -0.118),
    new THREE.Vector2(0.109, -0.118),
    new THREE.Vector2(0.109, -0.185),
    new THREE.Vector2(0.095, -0.198),
    new THREE.Vector2(0.045, -0.198),
    new THREE.Vector2(0.045, -0.194),
    new THREE.Vector2(0.093, -0.194),
    new THREE.Vector2(0.106, -0.183),
    new THREE.Vector2(0.106, -0.118),
  ];
  const cowlGeom = trackGeom(new THREE.LatheGeometry(cowlProfile, 32));
  cowlGeom.rotateZ(-Math.PI / 2);
  cowlGeom.computeVertexNormals();
  coverRig.spinGroup.add(new THREE.Mesh(cowlGeom, coverMat));

  const grilleBarGeom = trackGeom(new THREE.BoxGeometry(0.003, 0.092, 0.003));
  const grilleInst = new THREE.InstancedMesh(grilleBarGeom, coverMat, 8);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI;
    dummy.position.set(-0.196, 0, 0);
    dummy.rotation.set(angle, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    grilleInst.setMatrixAt(i, dummy.matrix);
  }
  grilleInst.instanceMatrix.needsUpdate = true;
  coverRig.spinGroup.add(grilleInst);
  tagPartHierarchy(coverRig.offsetGroup, 'fan_cover');

  const parts = partsBuilder as Record<MotorPartId, MotorPartRig>;
  let wasRotorActive = false;

  const updateFromTelemetry = (
    telemetry: MotorTelemetryState,
    explodeFactor: number,
    selectedPartId: MotorPartId | null,
  ): void => {
    // @per-frame-begin
    // 1. Update offsets, rotor spins, and selection highlight (zero heap allocations)
    for (let i = 0; i < MOTOR_PART_IDS.length; i++) {
      const partId = MOTOR_PART_IDS[i]!;
      const desc = MOTOR_PARTS_CATALOG[partId];
      const rig = parts[partId];

      rig.offsetGroup.position.set(
        desc.explodeOffset[0] * explodeFactor,
        desc.explodeOffset[1] * explodeFactor,
        desc.explodeOffset[2] * explodeFactor,
      );

      if (desc.spinsWithRotor) {
        rig.spinGroup.rotation.x = telemetry.thetaRotorRad * desc.spinSpeedFactor;
      }

      const isSelected = selectedPartId === partId;
      for (let mIdx = 0; mIdx < rig.highlightMaterials.length; mIdx++) {
        const entry = rig.highlightMaterials[mIdx]!;
        if (isSelected) {
          entry.material.emissive.copy(_highlightColor);
          entry.material.emissiveIntensity = 0.35;
        } else {
          entry.material.emissive.setHex(entry.baseEmissiveHex);
          entry.material.emissiveIntensity = entry.baseEmissiveIntensity;
        }
      }
    }

    // 2. Stator frame translucency above 25% explode so air gap & cage become visible
    if (explodeFactor > 0.25) {
      const t = Math.min(1, (explodeFactor - 0.25) / 0.5);
      frameMat.transparent = true;
      frameMat.opacity = 1 - 0.72 * t;
      frameMat.depthWrite = false;
    } else {
      frameMat.transparent = false;
      frameMat.opacity = 1;
      frameMat.depthWrite = true;
    }

    // 3. Live brass Y/D jumpers in terminal box
    deltaLinksMesh.visible = telemetry.k_conn === 1;
    starLinksMesh.visible = telemetry.k_conn === 3;

    // 4. Stator phase U/V/W live current color mapping
    const phaseNormBase = 16;
    const isStatorWindingsSelected = selectedPartId === 'stator_windings';
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const instA = telemetry.statorPhaseCurrentsInstantA[pIdx]!;
      const norm = Math.max(-1, Math.min(1, instA / phaseNormBase));
      const mag = Math.abs(norm);
      const mat = phaseMaterials[pIdx]!;
      mat.color.copy(_phaseBaseColor);
      if (isStatorWindingsSelected) {
        mat.emissive.copy(_highlightColor);
        mat.emissiveIntensity = 0.3 + 0.3 * mag;
      } else if (mag > 0.03) {
        mat.emissive.copy(norm >= 0 ? _phasePosEmissive : _phaseNegEmissive);
        mat.emissiveIntensity = 0.85 * mag;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    // 5. Rotor cage bar currents at slip frequency f_2 (theta_field - theta_rotor)
    const relSlipAngle = telemetry.thetaFieldRad - telemetry.thetaRotorRad;
    const rotorCurrentActivity =
      telemetry.airGapFluxRatio > 0.02
        ? Math.min(1, Math.abs(telemetry.rotorCopperLossW) / 900 + Math.abs(telemetry.electromagneticTorqueNm) / 70)
        : 0;

    if (rotorCurrentActivity > 0 || wasRotorActive) {
      for (let b = 0; b < CAGE_BAR_COUNT; b++) {
        const barAngle = (b / CAGE_BAR_COUNT) * Math.PI * 2;
        const spatialWave = Math.cos(POLE_PAIRS * (relSlipAngle - barAngle));
        const intensity = rotorCurrentActivity * spatialWave;
        if (intensity >= 0) {
          _scratchColor.lerpColors(_barIdleColor, _barPosColor, Math.min(1, intensity));
        } else {
          _scratchColor.lerpColors(_barIdleColor, _barNegColor, Math.min(1, -intensity));
        }
        cageBarsInst.setColorAt(b, _scratchColor);
      }
      if (cageBarsInst.instanceColor) {
        cageBarsInst.instanceColor.needsUpdate = true;
      }
      wasRotorActive = rotorCurrentActivity > 0;
    }
    // @per-frame-end
  };

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
    });
    for (const g of geometriesToDispose) {
      g.dispose();
    }
    for (const m of materialsToDispose) {
      m.dispose();
    }
    for (const tex of texturesToDispose) {
      tex.dispose();
    }
  };

  return {
    root,
    parts,
    updateFromTelemetry,
    dispose,
  };
}
