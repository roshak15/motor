import * as THREE from 'three';

export interface LabWorkbenchRig {
  readonly group: THREE.Group;
  dispose(): void;
}

export function buildLabWorkbench(): LabWorkbenchRig {
  const group = new THREE.Group();
  group.name = 'lab_workbench';

  const benchGeom = new THREE.BoxGeometry(1.1, 0.024, 0.6);
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.12,
  });
  const benchMesh = new THREE.Mesh(benchGeom, benchMat);
  benchMesh.position.set(0.05, -0.148, 0);
  group.add(benchMesh);

  const gridHelper = new THREE.GridHelper(3, 30, 0x334155, 0x1e293b);
  gridHelper.position.set(0, -0.161, 0);
  group.add(gridHelper);

  const dispose = (): void => {
    benchGeom.dispose();
    benchMat.dispose();
    gridHelper.dispose();
  };

  return { group, dispose };
}
