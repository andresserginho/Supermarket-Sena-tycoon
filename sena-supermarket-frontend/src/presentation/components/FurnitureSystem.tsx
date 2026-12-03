// src/presentation/components/FurnitureSystem.tsx
import React, { Suspense, useRef, useState, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { useGLTFModel } from '../utils/gltfLoader';
import {
  useSimulationStore,
  type LooseProduct,
  type ShelfProductPlacement,
} from '../../application/store/useSimulationStore';
import {
  groundColliders,
  registerObjectMeshColliders,
  removeObjectMeshColliders,
  supermarketFloorColliders,
  worldColliders,
} from '../utils/colliders';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import {
  getSupermarketFloorSurfaceY,
  SUPERMARKET_BOUNDS,
  SUPERMARKET_FLOOR_Y,
  isFootprintInsideSupermarket,
} from '../../application/data/supermarketBounds';
import {
  getRotatedFurnitureFootprint,
  getFurnitureFootprint,
  getProductMetaverseSize,
} from '../../application/data/productModels';
import { CashRegister3D } from './CashRegister3D';

interface PlacedFurniture {
  uid: string;
  catalogId: string;
  model: string;
  color?: string;
  position: [number, number, number];
  rotation: [number, number, number];
}

const getModelConfig = (modelPath: string) => {
  if (modelPath.includes('mesa%20caja%20registradora') || modelPath.includes('mesa caja registradora')) {
    return { desiredHeight: 1.05, yOffset: 0 };
  }
  if (
    modelPath.toLowerCase().includes('frutero') ||
    modelPath.toLowerCase().includes('caja_madera_frutas') ||
    modelPath.toLowerCase().includes('caja madera frutas')
  ) {
    return { desiredHeight: 1.35, yOffset: 0 };
  }
  if (
    modelPath.toLowerCase().includes('estante') ||
    modelPath.toLowerCase().includes('revistero')
  ) {
    return { desiredHeight: modelPath.toLowerCase().includes('doble') ? 1.95 : 1.75, yOffset: 0 };
  }
  return { desiredHeight: 1.35, yOffset: 0 };
};

const getModelScale = (scene: THREE.Object3D, desiredHeight: number) => {
  const bounds = new THREE.Box3().setFromObject(scene);
  const sourceHeight = bounds.getSize(new THREE.Vector3()).y;
  return sourceHeight > 0.001 ? desiredHeight / sourceHeight : 1;
};

const STORE_BOUNDS = SUPERMARKET_BOUNDS;
const SHELF_SLOT_WIDTH = 0.24;
const SHELF_SLOT_DEPTH = 0.18;
const SHELF_EDGE_MARGIN = 0.035;

interface ShelfSurface {
  level: number;
  topY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ShelfSlot extends ShelfProductPlacement {
  x: number;
  z: number;
  topY: number;
}

interface ShelfSlotCandidate extends ShelfSlot {
  score: number;
}

function getShelfSurfaces(
  model: THREE.Object3D,
  modelScale: number,
  normalizedOffset: THREE.Vector3,
): ShelfSurface[] {
  const surfaces: ShelfSurface[] = [];
  model.updateWorldMatrix(true, true);
  const inverseModelMatrix = model.matrixWorld.clone().invert();
  model.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    const relativeMatrix = inverseModelMatrix.clone().multiply(mesh.matrixWorld);
    const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(relativeMatrix);
    const size = bounds.getSize(new THREE.Vector3());
    const width = size.x * modelScale;
    const depth = size.z * modelScale;
    const thickness = size.y * modelScale;
    if (width < 0.35 || depth < 0.35 || thickness > 0.14) return;

    const surface = {
      level: -1,
      topY: bounds.max.y * modelScale + normalizedOffset.y,
      minX: bounds.min.x * modelScale + normalizedOffset.x,
      maxX: bounds.max.x * modelScale + normalizedOffset.x,
      minZ: bounds.min.z * modelScale + normalizedOffset.z,
      maxZ: bounds.max.z * modelScale + normalizedOffset.z,
    };
    const existing = surfaces.find((candidate) => Math.abs(candidate.topY - surface.topY) < 0.025);
    if (existing) {
      existing.minX = Math.min(existing.minX, surface.minX);
      existing.maxX = Math.max(existing.maxX, surface.maxX);
      existing.minZ = Math.min(existing.minZ, surface.minZ);
      existing.maxZ = Math.max(existing.maxZ, surface.maxZ);
      existing.topY = Math.max(existing.topY, surface.topY);
    } else {
      surfaces.push(surface);
    }
  });

  const normalizedSurfaces = surfaces
    .sort((a, b) => a.topY - b.topY)
    .map((surface, level) => ({ ...surface, level }));

  if (normalizedSurfaces.length >= 2) return normalizedSurfaces;

  const modelBounds = new THREE.Box3().setFromObject(model);
  const modelSize = modelBounds.getSize(new THREE.Vector3()).multiplyScalar(modelScale);
  if (modelSize.x < 0.35 || modelSize.z < 0.35 || modelSize.y < 0.45) {
    return normalizedSurfaces;
  }

  const fallbackMinX = -modelSize.x / 2 + normalizedOffset.x;
  const fallbackMaxX = modelSize.x / 2 + normalizedOffset.x;
  const fallbackMinZ = -modelSize.z / 2 + normalizedOffset.z;
  const fallbackMaxZ = modelSize.z / 2 + normalizedOffset.z;
  const floorY = normalizedOffset.y + 0.12;
  const topY = normalizedOffset.y + modelSize.y - 0.08;
  return Array.from({ length: 8 }, (_, level) => ({
    level,
    topY: floorY + ((topY - floorY) * level) / 7,
    minX: fallbackMinX,
    maxX: fallbackMaxX,
    minZ: fallbackMinZ,
    maxZ: fallbackMaxZ,
  }));
}

function findShelfSlot(
  surfaces: ShelfSurface[],
  localHit: THREE.Vector3,
  shelfUid: string,
  shelfRotationY: number,
  heldProductId: string,
  modelTopY: number,
  looseProducts: LooseProduct[],
  worldToShelfLocal: (position: THREE.Vector3) => THREE.Vector3,
): ShelfSlotCandidate | null {
  const productSize = getProductMetaverseSize(heldProductId);

  const candidates: ShelfSlotCandidate[] = [];
  for (const surface of surfaces) {
    const nextSurface = surfaces.find((candidate) => candidate.topY > surface.topY + 0.025);
    const availableHeight = (nextSurface?.topY ?? modelTopY) - surface.topY - 0.025;
    if (productSize.height > availableHeight) continue;

    const width = surface.maxX - surface.minX - SHELF_EDGE_MARGIN * 2;
    const depth = surface.maxZ - surface.minZ - SHELF_EDGE_MARGIN * 2;
    const columns = Math.floor(width / SHELF_SLOT_WIDTH);
    const rows = Math.floor(depth / SHELF_SLOT_DEPTH);
    if (columns < 1 || rows < 1) continue;

    const clickIsNearSurface =
      localHit.x >= surface.minX - 0.12 && localHit.x <= surface.maxX + 0.12 &&
      localHit.z >= surface.minZ - 0.12 && localHit.z <= surface.maxZ + 0.12;
    if (!clickIsNearSurface) continue;

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = surface.minX + SHELF_EDGE_MARGIN + SHELF_SLOT_WIDTH * (column + 0.5);
        const z = surface.minZ + SHELF_EDGE_MARGIN + SHELF_SLOT_DEPTH * (row + 0.5);
        const occupied = looseProducts.some((product) => {
          if (
            product.shelfSlot?.shelfUid === shelfUid &&
            product.shelfSlot.level === surface.level &&
            product.shelfSlot.row === row &&
            product.shelfSlot.column === column
          ) return true;

          const localPosition = worldToShelfLocal(new THREE.Vector3(...product.position));
          return (
            Math.abs(localPosition.y - (surface.topY + 0.14)) < 0.12 &&
            Math.abs(localPosition.x - x) < SHELF_SLOT_WIDTH / 2 &&
            Math.abs(localPosition.z - z) < SHELF_SLOT_DEPTH / 2
          );
        });
        if (occupied) continue;

        const horizontalDistance = (localHit.x - x) ** 2 + (localHit.z - z) ** 2;
        const verticalDistance = (localHit.y - surface.topY) ** 2 * 4;
        candidates.push({
          shelfUid,
          level: surface.level,
          row,
          column,
          rotationY: shelfRotationY,
          x,
          z,
          topY: surface.topY,
          score: horizontalDistance + verticalDistance,
        });
      }
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0] ?? null;
}

const SpawningFurniture: React.FC<{ holdingData: any, onPlace: (pos: [number, number, number], rotation: [number, number, number]) => void, onCancel: () => void }> = ({ holdingData, onPlace, onCancel }) => {
  const gltf = useGLTFModel(holdingData.model) as any;
  const scene = gltf.scene;
  const clone = useMemo(() => scene.clone(true), [scene]);
  
  const groupRef = useRef<THREE.Group>(null);
  const { camera, gl, scene: worldScene } = useThree();
  const rightController = useXRInputSourceState('controller', 'right');
  const [isValidPos, setIsValidPos] = useState(false);
  const isValidPosRef = useRef(false);
  const rotationY = useRef(0);
  const rotationCooldown = useRef(0);
  const placementPoint = useRef(new THREE.Vector3());
  const previewPositionInitialized = useRef(false);
  const raycaster = useRef(new THREE.Raycaster());
  const surfaceMeshes = useRef<THREE.Mesh[]>([]);
  const lastSurfaceScan = useRef(-1);
  const modelBounds = useMemo(() => new THREE.Box3().setFromObject(clone), [clone]);
  const modelCenter = useMemo(() => modelBounds.getCenter(new THREE.Vector3()), [modelBounds]);

  useEffect(() => {
    if (holdingData.color) {
      clone.traverse((child: any) => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
          child.material.color.set(holdingData.color);
        }
      });
    }
  }, [clone, holdingData.color]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    const elapsed = performance.now() / 1000;
    if (elapsed - lastSurfaceScan.current >= 0.5) {
      surfaceMeshes.current = [];
      worldScene.traverse((object: THREE.Object3D) => {
        if (!(object as THREE.Mesh).isMesh) return;
        const mesh = object as THREE.Mesh;
        if (mesh.userData.supermarketFloor !== true) return;
        let ancestor: THREE.Object3D | null = object;
        while (ancestor) {
          if (ancestor.userData.furniturePreview) return;
          ancestor = ancestor.parent;
        }
        const bounds = new THREE.Box3().setFromObject(mesh);
        if (
          bounds.max.x < STORE_BOUNDS.minX || bounds.min.x > STORE_BOUNDS.maxX ||
          bounds.max.z < STORE_BOUNDS.minZ || bounds.min.z > STORE_BOUNDS.maxZ ||
          bounds.max.y < SUPERMARKET_FLOOR_Y - 0.15 || bounds.min.y > 4
        ) return;
        surfaceMeshes.current.push(mesh);
      });
      lastSurfaceScan.current = elapsed;
    }
    
    const rayOrigin = new THREE.Vector3();
    const rayDirection = new THREE.Vector3();
    if (gl.xr.isPresenting && rightController?.object) {
      rightController.object.getWorldPosition(rayOrigin);
      rightController.object.getWorldDirection(rayDirection).negate();
    } else {
      camera.getWorldPosition(rayOrigin);
      camera.getWorldDirection(rayDirection);
    }
    raycaster.current.set(rayOrigin, rayDirection);
    raycaster.current.far = 8;
    const hit = raycaster.current.intersectObjects(surfaceMeshes.current, false).find((intersection) => {
      if (!intersection.face) return false;
      const normal = intersection.face.normal.clone().applyNormalMatrix(
        new THREE.Matrix3().getNormalMatrix(intersection.object.matrixWorld),
      );
      return intersection.object.userData.supermarketFloor
        ? Math.abs(normal.y) > 0.55
        : normal.y > 0.55;
    });

    if (hit) {
      placementPoint.current.copy(hit.point);
      previewPositionInitialized.current = true;
    } else if (!previewPositionInitialized.current) {
      camera.getWorldPosition(rayOrigin);
      camera.getWorldDirection(rayDirection);
      rayDirection.y = 0;
      if (rayDirection.lengthSq() < 0.001) rayDirection.set(1, 0, 0);
      rayDirection.normalize();
      rayOrigin.addScaledVector(rayDirection, 1.8);
      placementPoint.current.set(
        rayOrigin.x,
        getSupermarketFloorSurfaceY(rayOrigin.x, rayOrigin.z) ?? SUPERMARKET_FLOOR_Y,
        rayOrigin.z,
      );
      previewPositionInitialized.current = true;
    } else {
      groupRef.current.getWorldPosition(placementPoint.current);
    }

    groupRef.current.parent?.worldToLocal(placementPoint.current);
    rotationCooldown.current -= delta;
    const stick = rightController?.gamepad?.['xr-standard-thumbstick'];
    if (stick && Math.abs(stick.xAxis ?? 0) > 0.65 && rotationCooldown.current <= 0) {
      rotationY.current += Math.sign(stick.xAxis ?? 0) * Math.PI / 8;
      rotationCooldown.current = 0.25;
    }

    groupRef.current.position.copy(placementPoint.current);
    groupRef.current.rotation.y = rotationY.current;

    const previewFootprint = getRotatedFurnitureFootprint(holdingData.catalogId, rotationY.current);
    if (previewFootprint) {
      groupRef.current.position.x = THREE.MathUtils.clamp(
        groupRef.current.position.x,
        STORE_BOUNDS.minX + previewFootprint.halfWidth,
        STORE_BOUNDS.maxX - previewFootprint.halfWidth,
      );
      groupRef.current.position.z = THREE.MathUtils.clamp(
        groupRef.current.position.z,
        STORE_BOUNDS.minZ + previewFootprint.halfDepth,
        STORE_BOUNDS.maxZ - previewFootprint.halfDepth,
      );
    }

    groupRef.current.updateMatrixWorld(true);
    const placedBox = new THREE.Box3().setFromObject(groupRef.current);
    const placedCenter = placedBox.getCenter(new THREE.Vector3());
    const footprint = getRotatedFurnitureFootprint(holdingData.catalogId, rotationY.current);
    const insideStore = Boolean(
      surfaceMeshes.current.length > 0 &&
      footprint &&
      isFootprintInsideSupermarket(
        placedCenter.x,
        placedCenter.z,
        footprint.halfWidth,
        footprint.halfDepth,
      ),
    );
    let collision = !insideStore;
    for (const collider of worldColliders) {
      const isFloor = groundColliders.has(collider) ||
        supermarketFloorColliders.includes(collider) ||
        collider.max.y <= SUPERMARKET_FLOOR_Y + 0.01;
      const isBoundaryWall =
        collider.max.x < STORE_BOUNDS.minX - 0.2 ||
        collider.min.x > STORE_BOUNDS.maxX + 0.2 ||
        collider.max.z < STORE_BOUNDS.minZ - 0.2 ||
        collider.min.z > STORE_BOUNDS.maxZ + 0.2;
      if (insideStore && !isFloor && !isBoundaryWall && placedBox.intersectsBox(collider)) {
        collision = true;
        break;
      }
    }
    const nextIsValid = !collision;
    if (isValidPosRef.current !== nextIsValid) {
      isValidPosRef.current = nextIsValid;
      setIsValidPos(nextIsValid);
    }
  });

  useEffect(() => {
    const placePreview = () => {
      if (!isValidPosRef.current || !groupRef.current) return;
      onPlace(
        [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z],
        [0, groupRef.current.rotation.y, 0],
      );
    };
    const handleFurniturePlacement = () => placePreview();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'q') onCancel();
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        rotationY.current += Math.PI / 8;
      }
      if (e.code === 'KeyP' && isValidPosRef.current && groupRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onPlace(
          [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z],
          [0, groupRef.current.rotation.y, 0],
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('vr-place-furniture', handleFurniturePlacement);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('vr-place-furniture', handleFurniturePlacement);
    };
  }, [gl, onPlace, onCancel]);

  const config = getModelConfig(holdingData.model);
  const modelScale = useMemo(() => getModelScale(clone, config.desiredHeight), [clone, config.desiredHeight]);
  const normalizedOffset = useMemo(() => new THREE.Vector3(
    -modelCenter.x * modelScale,
    -modelBounds.min.y * modelScale,
    -modelCenter.z * modelScale,
  ), [modelBounds.min.y, modelCenter, modelScale]);

  return (
    <group
      ref={(group) => {
        groupRef.current = group;
        if (group) group.userData.furniturePreview = true;
      }}
    >
      <group scale={modelScale} position={normalizedOffset}>
        <primitive object={clone} />
      </group>
      <mesh position={[0, modelBounds.getSize(new THREE.Vector3()).y * modelScale / 2, 0]}>
        <boxGeometry args={[
          modelBounds.getSize(new THREE.Vector3()).x * modelScale,
          modelBounds.getSize(new THREE.Vector3()).y * modelScale,
          modelBounds.getSize(new THREE.Vector3()).z * modelScale,
        ]} />
        <meshBasicMaterial color={isValidPos ? '#22c55e' : '#ef4444'} wireframe transparent opacity={0.72} />
      </mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.035, 0.055, 24]} />
        <meshBasicMaterial color={isValidPos ? '#22c55e' : '#ef4444'} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

const FurnitureLoadingPreview: React.FC<{ holdingData: { catalogId: string; model: string } }> = ({ holdingData }) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const cameraPosition = useRef(new THREE.Vector3());
  const direction = useRef(new THREE.Vector3());
  const footprint = getFurnitureFootprint(holdingData.catalogId);
  const width = (footprint?.halfWidth ?? 0.6) * 2;
  const depth = (footprint?.halfDepth ?? 0.5) * 2;
  const height = getModelConfig(holdingData.model).desiredHeight;

  useFrame(() => {
    if (!groupRef.current) return;
    camera.getWorldPosition(cameraPosition.current);
    camera.getWorldDirection(direction.current);
    direction.current.y = 0;
    if (direction.current.lengthSq() < 0.001) direction.current.set(1, 0, 0);
    direction.current.normalize();
    cameraPosition.current.addScaledVector(direction.current, 1.8);

    const floorY = getSupermarketFloorSurfaceY(cameraPosition.current.x, cameraPosition.current.z);
    groupRef.current.position.set(
      cameraPosition.current.x,
      floorY ?? SUPERMARKET_FLOOR_Y,
      cameraPosition.current.z,
    );
    groupRef.current.rotation.y = Math.atan2(direction.current.x, direction.current.z);

    const isInside = Boolean(footprint && isFootprintInsideSupermarket(
      cameraPosition.current.x,
      cameraPosition.current.z,
      footprint.halfWidth,
      footprint.halfDepth,
    ));
    materialRef.current?.color.set(isInside ? '#22c55e' : '#ef4444');
  });

  return (
    <group
      ref={groupRef}
      userData={{ furniturePreview: true }}
      position={[0, SUPERMARKET_FLOOR_Y, 0]}
    >
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshBasicMaterial
          ref={materialRef}
          color="#ef4444"
          wireframe
          transparent
          opacity={0.72}
        />
      </mesh>
    </group>
  );
};

const PlacedItem: React.FC<{ data: PlacedFurniture }> = ({ data }) => {
  const gltf = useGLTFModel(data.model) as any;
  const { camera } = useThree();
  const scene = gltf.scene;
  const clone = useMemo(() => scene.clone(true), [scene]);
  const groupRef = useRef<THREE.Group>(null);
  const heldProduct = useSimulationStore((state) => state.heldProduct);
  const dropProduct = useSimulationStore((state) => state.dropProduct);
  const isFruitDisplay =
    data.catalogId === 'mueble_caja_frutas' ||
    data.catalogId === 'mueble_caja_frutas_divisiones';
  const isShelf =
    data.catalogId.toLowerCase().includes('estante') ||
    isFruitDisplay;
  const config = getModelConfig(data.model);
  const modelScale = useMemo(() => getModelScale(clone, config.desiredHeight), [clone, config.desiredHeight]);
  const modelBounds = useMemo(() => new THREE.Box3().setFromObject(clone), [clone]);
  const modelCenter = useMemo(() => modelBounds.getCenter(new THREE.Vector3()), [modelBounds]);
  const normalizedOffset = useMemo(() => new THREE.Vector3(
    -modelCenter.x * modelScale,
    -modelBounds.min.y * modelScale,
    -modelCenter.z * modelScale,
  ), [modelBounds.min.y, modelCenter, modelScale]);
  const shelfSurfaces = useMemo(
    () => {
      if (!isShelf) return [];
      const detected = getShelfSurfaces(clone, modelScale, normalizedOffset);
      if (!isFruitDisplay) return detected;

      const topY = normalizedOffset.y + modelBounds.max.y * modelScale - 0.025;
      const minX = -modelBounds.getSize(new THREE.Vector3()).x * modelScale * 0.34 + normalizedOffset.x;
      const maxX = modelBounds.getSize(new THREE.Vector3()).x * modelScale * 0.34 + normalizedOffset.x;
      const minZ = -modelBounds.getSize(new THREE.Vector3()).z * modelScale * 0.34 + normalizedOffset.z;
      const maxZ = modelBounds.getSize(new THREE.Vector3()).z * modelScale * 0.34 + normalizedOffset.z;
      return [{
        level: 0,
        topY,
        minX,
        maxX,
        minZ,
        maxZ,
      }];
    },
    [clone, isShelf, isFruitDisplay, modelScale, normalizedOffset, modelBounds],
  );
  
  useEffect(() => {
    if (data.color) {
      clone.traverse((child: any) => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
          child.material.color.set(data.color);
        }
      });
    }
    
    if (!groupRef.current) return;
    groupRef.current.updateMatrixWorld(true);
    const colliders = isFruitDisplay
      ? []
      : registerObjectMeshColliders(groupRef.current);
    const visualBounds = new THREE.Box3().setFromObject(groupRef.current);
    const furnitureBounds = isFruitDisplay
      ? visualBounds.clone()
      : visualBounds;
    worldColliders.push(furnitureBounds);
    return () => {
      removeObjectMeshColliders(colliders);
      const boundsIndex = worldColliders.indexOf(furnitureBounds);
      if (boundsIndex >= 0) worldColliders.splice(boundsIndex, 1);
    }
  }, [clone, data.color, data.position, data.rotation, isFruitDisplay]);

  return (
    <group
      ref={groupRef}
      position={data.position} 
      rotation={data.rotation}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!heldProduct || !isShelf || !groupRef.current || shelfSurfaces.length === 0) return;

        groupRef.current.updateWorldMatrix(true, true);
        const localHit = groupRef.current.worldToLocal(e.point.clone());
        const state = useSimulationStore.getState();
        const shelfWorldPosition = new THREE.Vector3();
        const cameraWorldPosition = camera.getWorldPosition(new THREE.Vector3());
        groupRef.current.getWorldPosition(shelfWorldPosition);
        const outwardAngle = Math.atan2(
          cameraWorldPosition.x - shelfWorldPosition.x,
          cameraWorldPosition.z - shelfWorldPosition.z,
        );
        const slot = findShelfSlot(
          shelfSurfaces,
          localHit,
          data.uid,
          outwardAngle,
          heldProduct.productId,
          modelBounds.max.y * modelScale + normalizedOffset.y,
          state.looseProducts,
          (position) => groupRef.current!.worldToLocal(position),
        );
        if (!slot) return;

        const productHeight = getProductMetaverseSize(heldProduct.productId).height;
        const worldPosition = groupRef.current.localToWorld(
          new THREE.Vector3(slot.x, slot.topY, slot.z),
        );
        const productCenterY = worldPosition.y + productHeight / 2;
        dropProduct(
          [worldPosition.x, productCenterY, worldPosition.z],
          productCenterY,
          {
            shelfUid: slot.shelfUid,
            level: slot.level,
            row: slot.row,
            column: slot.column,
            rotationY: slot.rotationY,
          },
        );
      }}
      onPointerOver={() => document.body.style.cursor = 'pointer'}
      onPointerOut={() => document.body.style.cursor = 'auto'}
    >
      <group scale={modelScale} position={normalizedOffset}>
        <primitive object={clone} />
      </group>
      {data.catalogId === 'mueble_caja' && (
        <>
          <OfficialRegisterScreen />
          <CashRegister3D />
        </>
      )}
    </group>
  );
};

const OfficialRegisterScreen: React.FC = () => {
  const { scene } = useGLTFModel(MODELOS_3D.pantallaRegistradora);
  const model = useMemo(() => scene.clone(true), [scene]);
  const transform = useMemo(() => {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = new THREE.Vector3(
      size.x > 0.001 ? 0.45 / size.x : 1,
      size.y > 0.001 ? 0.32 / size.y : 1,
      size.z > 0.001 ? 0.23 / size.z : 1,
    );
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(-center.x * scale.x, -bounds.min.y * scale.y, -center.z * scale.z),
    };
  }, [model]);

  return (
    <group position={[0.55, 1.05, 0.05]} scale={transform.scale} >
      <group position={transform.offset}>
        <primitive object={model} />
      </group>
    </group>
  );
};

export const FurnitureSystem: React.FC = () => {
  const store = useSimulationStore() as any;
  const holdingFurniture = store.holdingFurniture || null;
  const placedFurniture: PlacedFurniture[] = store.placedFurniture || [];
  
  const setPlacedFurniture = store.setPlacedFurniture || ((arr: any) => useSimulationStore.setState({ placedFurniture: arr } as any));
  const setFurnitureInventory = store.setFurnitureInventory || ((arr: any) => useSimulationStore.setState({ furnitureInventory: arr } as any));
  const furnitureInventory = store.furnitureInventory || [];

  const handlePlace = (pos: [number, number, number], rotation: [number, number, number]) => {
    if (!holdingFurniture) return;
    if (!furnitureInventory.some((item: any) => item.uid === holdingFurniture.uid)) return;
    const footprint = getRotatedFurnitureFootprint(holdingFurniture.catalogId, rotation[1]);
    if (
      !footprint ||
      !isFootprintInsideSupermarket(pos[0], pos[2], footprint.halfWidth, footprint.halfDepth)
    ) return;
    
    const newPlaced: PlacedFurniture = {
      uid: holdingFurniture.uid,
      catalogId: holdingFurniture.catalogId,
      model: holdingFurniture.model,
      color: holdingFurniture.color,
      position: pos,
      rotation
    };

    setPlacedFurniture([...placedFurniture, newPlaced]);
    setFurnitureInventory(furnitureInventory.filter((item: any) => item.uid !== holdingFurniture.uid));
    
    useSimulationStore.setState({ holdingFurniture: null } as any);
  };

  const handleCancel = () => {
    useSimulationStore.setState({ holdingFurniture: null } as any);
  };

  return (
    <group>
      {placedFurniture.map(item => (
        <PlacedItem key={item.uid} data={item} />
      ))}

      {holdingFurniture && (
        <Suspense fallback={<FurnitureLoadingPreview holdingData={holdingFurniture} />}>
          <SpawningFurniture
            holdingData={holdingFurniture}
            onPlace={handlePlace}
            onCancel={handleCancel}
          />
        </Suspense>
      )}
    </group>
  );
};

export default FurnitureSystem;
