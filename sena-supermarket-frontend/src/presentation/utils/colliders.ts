import * as THREE from 'three';

// Almacena las cajas delimitadoras de colisión extraídas de las mallas reales
export const worldColliders: THREE.Box3[] = [];
export const supermarketFloorColliders: THREE.Box3[] = [];
export const groundColliders = new Set<THREE.Box3>();
export const meshColliders: THREE.Mesh[] = [];

const surfaceRaycaster = new THREE.Raycaster();
const downward = new THREE.Vector3(0, -1, 0);

export function addMeshColliderFromMesh(source: THREE.Mesh) {
  source.updateWorldMatrix(true, false);
  const collider = new THREE.Mesh(
    source.geometry,
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  );
  source.matrixWorld.decompose(collider.position, collider.quaternion, collider.scale);
  collider.updateMatrixWorld(true);
  meshColliders.push(collider);
  return collider;
}

export function registerObjectMeshColliders(object: THREE.Object3D) {
  const meshes: THREE.Mesh[] = [];
  object.updateWorldMatrix(true, true);
  object.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    meshColliders.push(mesh);
    meshes.push(mesh);
  });
  return meshes;
}

export function removeObjectMeshColliders(meshes: THREE.Mesh[]) {
  meshes.forEach((mesh) => {
    const index = meshColliders.indexOf(mesh);
    if (index >= 0) meshColliders.splice(index, 1);
  });
}

export function getHighestMeshSurfaceY(
  x: number,
  z: number,
  maxY: number,
  minY: number,
  ignoredRoot?: THREE.Object3D | null,
) {
  if (maxY <= minY || meshColliders.length === 0) return null;

  const candidates = ignoredRoot
    ? meshColliders.filter((mesh) => {
        let parent: THREE.Object3D | null = mesh;
        while (parent) {
          if (parent === ignoredRoot) return false;
          parent = parent.parent;
        }
        return true;
      })
    : meshColliders;

  surfaceRaycaster.set(new THREE.Vector3(x, maxY, z), downward);
  surfaceRaycaster.near = 0;
  surfaceRaycaster.far = maxY - minY;
  const hit = surfaceRaycaster.intersectObjects(candidates, false)[0];
  return hit ? hit.point.y : null;
}

export function addGroundCollider(mesh: THREE.Object3D, thickness = 0.04) {
  const box = new THREE.Box3().setFromObject(mesh);
  const surfaceY = box.max.y;
  box.min.y = surfaceY - thickness;
  box.max.y = surfaceY;
  worldColliders.push(box);
  groundColliders.add(box);
}

export function clearColliders() {
  worldColliders.length = 0;
  supermarketFloorColliders.length = 0;
  groundColliders.clear();
  meshColliders.length = 0;
}
