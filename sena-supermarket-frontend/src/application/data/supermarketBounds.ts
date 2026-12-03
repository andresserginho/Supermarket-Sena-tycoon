import * as THREE from 'three';

export const SUPERMARKET_BOUNDS = {
  minX: -23.54,
  maxX: -9.43,
  minZ: -6.02,
  maxZ: 5.49,
};

export const DELIVERY_ZONE = {
  centerX: -16.5,
  centerZ: 7.8,
  minZ: 6.55,
  maxZ: 9.05,
};

export let SUPERMARKET_FLOOR_Y = 0.035;
const floorMeshes = new Set<THREE.Mesh>();
const floorRaycaster = new THREE.Raycaster();
const floorRayOrigin = new THREE.Vector3();
const floorRayDirection = new THREE.Vector3(0, -1, 0);

export const hasRegisteredSupermarketFloor = () => floorMeshes.size > 0;

export function setSupermarketFloorY(floorY: number) {
  SUPERMARKET_FLOOR_Y = floorY;
}

export function registerSupermarketFloorMesh(mesh: THREE.Mesh) {
  floorMeshes.add(mesh);
  return () => floorMeshes.delete(mesh);
}

export function setSupermarketBounds(minX: number, maxX: number, minZ: number, maxZ: number) {
  SUPERMARKET_BOUNDS.minX = minX;
  SUPERMARKET_BOUNDS.maxX = maxX;
  SUPERMARKET_BOUNDS.minZ = minZ;
  SUPERMARKET_BOUNDS.maxZ = maxZ;
}

export const isInsideSupermarket = (x: number, z: number) => {
  if (
    x < SUPERMARKET_BOUNDS.minX ||
    x > SUPERMARKET_BOUNDS.maxX ||
    z < SUPERMARKET_BOUNDS.minZ ||
    z > SUPERMARKET_BOUNDS.maxZ
  ) return false;
  return getSupermarketFloorSurfaceY(x, z) !== null;
};

export function getSupermarketFloorSurfaceY(x: number, z: number): number | null {
  if (floorMeshes.size === 0) return SUPERMARKET_FLOOR_Y;
  floorRayOrigin.set(x, SUPERMARKET_FLOOR_Y + 0.5, z);
  floorRaycaster.set(floorRayOrigin, floorRayDirection);
  floorRaycaster.near = 0;
  floorRaycaster.far = 1;
  const hit = floorRaycaster.intersectObjects(Array.from(floorMeshes), false).find(
    (intersection) => Math.abs(intersection.point.y - SUPERMARKET_FLOOR_Y) <= 0.35,
  );
  return hit?.point.y ?? null;
}

export const isFootprintInsideSupermarket = (x: number, z: number, halfWidth: number, halfDepth: number) => {
  if (
    x - halfWidth < SUPERMARKET_BOUNDS.minX ||
    x + halfWidth > SUPERMARKET_BOUNDS.maxX ||
    z - halfDepth < SUPERMARKET_BOUNDS.minZ ||
    z + halfDepth > SUPERMARKET_BOUNDS.maxZ
  ) return false;

  for (const xOffset of [-halfWidth, 0, halfWidth]) {
    for (const zOffset of [-halfDepth, 0, halfDepth]) {
      if (!isInsideSupermarket(x + xOffset, z + zOffset)) return false;
    }
  }
  return true;
};