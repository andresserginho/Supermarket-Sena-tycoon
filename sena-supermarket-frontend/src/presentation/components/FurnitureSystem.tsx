// src/presentation/components/FurnitureSystem.tsx
import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { preloadGLTFModel, useGLTFModel } from '../utils/gltfLoader';
import { useSimulationStore } from '../../application/store/useSimulationStore';
import { addObjectColliders, addShelfCollider, supermarketFloorColliders, shelfColliders, worldColliders } from '../utils/colliders';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { SUPERMARKET_BOUNDS } from '../../application/data/supermarketBounds';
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
  return { desiredHeight: 1.35, yOffset: 0 };
};

const getModelScale = (scene: THREE.Object3D, desiredHeight: number) => {
  const bounds = new THREE.Box3().setFromObject(scene);
  const sourceHeight = bounds.getSize(new THREE.Vector3()).y;
  return sourceHeight > 0.001 ? desiredHeight / sourceHeight : 1;
};

const FLOOR_Y = 0.081;
const STORE_BOUNDS = SUPERMARKET_BOUNDS;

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

  useFrame(() => {
    if (!groupRef.current) return;

    const elapsed = performance.now() / 1000;
    if (elapsed - lastSurfaceScan.current >= 0.5) {
      surfaceMeshes.current = [];
      worldScene.traverse((object: THREE.Object3D) => {
        if (!(object as THREE.Mesh).isMesh) return;
        let ancestor: THREE.Object3D | null = object;
        while (ancestor) {
          if (ancestor.userData.furniturePreview) return;
          ancestor = ancestor.parent;
        }
        const mesh = object as THREE.Mesh;
        const bounds = new THREE.Box3().setFromObject(mesh);
        if (
          bounds.max.x < STORE_BOUNDS.minX || bounds.min.x > STORE_BOUNDS.maxX ||
          bounds.max.z < STORE_BOUNDS.minZ || bounds.min.z > STORE_BOUNDS.maxZ ||
          bounds.max.y < FLOOR_Y - 0.15 || bounds.min.y > 4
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
      return normal.y > 0.55;
    });

    if (!hit) {
      if (isValidPosRef.current) {
        isValidPosRef.current = false;
        setIsValidPos(false);
      }
      return;
    }

    placementPoint.current.copy(hit.point);
    groupRef.current.parent?.worldToLocal(placementPoint.current);
    rotationCooldown.current -= 1 / 60;
      const stick = rightController?.gamepad?.['xr-standard-thumbstick'];
      if (stick && Math.abs(stick.xAxis ?? 0) > 0.65 && rotationCooldown.current <= 0) {
        rotationY.current += Math.sign(stick.xAxis ?? 0) * Math.PI / 8;
        rotationCooldown.current = 0.25;
      }

      groupRef.current.position.copy(placementPoint.current);
      groupRef.current.rotation.y = rotationY.current;

      groupRef.current.updateMatrixWorld(true);
      const placedBox = new THREE.Box3().setFromObject(groupRef.current);
      const insideStore =
        placedBox.min.x >= STORE_BOUNDS.minX && placedBox.max.x <= STORE_BOUNDS.maxX &&
        placedBox.min.z >= STORE_BOUNDS.minZ && placedBox.max.z <= STORE_BOUNDS.maxZ;
      let collision = !insideStore;
      for (const collider of [...worldColliders, ...shelfColliders]) {
        const isFloor = supermarketFloorColliders.includes(collider) || collider.max.y <= FLOOR_Y + 0.01;
        if (insideStore && !isFloor && placedBox.intersectsBox(collider)) {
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
    const handleMouseClick = (e: MouseEvent) => {
      const target = e.target;
      if (e.button === 0 && target instanceof Node && gl.domElement.contains(target) && isValidPosRef.current && groupRef.current) {
        onPlace(
          [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z],
          [0, groupRef.current.rotation.y, 0],
        );
      }
    };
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
      if (e.key.toLowerCase() === 'r') rotationY.current += Math.PI / 8;
      if ((e.code === 'KeyE' || e.key === 'Enter') && isValidPosRef.current && groupRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onPlace(
          [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z],
          [0, groupRef.current.rotation.y, 0],
        );
      }
    };

    window.addEventListener('pointerdown', handleMouseClick, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('vr-place-furniture', handleFurniturePlacement);
    return () => {
      window.removeEventListener('pointerdown', handleMouseClick, true);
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
      onClick={(event) => {
        if (!gl.xr.isPresenting) return;
        event.stopPropagation();
        if (!isValidPosRef.current || !groupRef.current) return;
        onPlace(
          [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z],
          [0, groupRef.current.rotation.y, 0],
        );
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

const PlacedItem: React.FC<{ data: PlacedFurniture, onPickUp: (uid: string) => void }> = ({ data, onPickUp }) => {
  const gltf = useGLTFModel(data.model) as any;
  const scene = gltf.scene;
  const clone = useMemo(() => scene.clone(true), [scene]);
  const groupRef = useRef<THREE.Group>(null);
  const heldProduct = useSimulationStore((state) => state.heldProduct);
  const dropProduct = useSimulationStore((state) => state.dropProduct);
  const config = getModelConfig(data.model);
  const modelScale = useMemo(() => getModelScale(clone, config.desiredHeight), [clone, config.desiredHeight]);
  const modelBounds = useMemo(() => new THREE.Box3().setFromObject(clone), [clone]);
  const modelCenter = useMemo(() => modelBounds.getCenter(new THREE.Vector3()), [modelBounds]);
  const normalizedOffset = useMemo(() => new THREE.Vector3(
    -modelCenter.x * modelScale,
    -modelBounds.min.y * modelScale,
    -modelCenter.z * modelScale,
  ), [modelBounds.min.y, modelCenter, modelScale]);
  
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
    const colliders = addObjectColliders(groupRef.current);
    const isShelf = data.catalogId.toLowerCase().includes('estante');
    const shelfBoxes: THREE.Box3[] = [];
    if (isShelf) {
      groupRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) shelfBoxes.push(addShelfCollider(child));
      });
    }
    return () => {
      colliders.forEach((collider) => {
        const idx = worldColliders.indexOf(collider);
        if (idx > -1) worldColliders.splice(idx, 1);
      });
      shelfBoxes.forEach((shelfBox) => {
        const shelfIndex = shelfColliders.indexOf(shelfBox);
        if (shelfIndex > -1) shelfColliders.splice(shelfIndex, 1);
      });
    }
  }, [clone, data.color, data.position]);

  return (
    <group
      ref={groupRef}
      position={data.position} 
      rotation={data.rotation}
      onClick={(e) => {
        e.stopPropagation();
        if (heldProduct) {
          const point = e.point;
          dropProduct([point.x, point.y + 0.1, point.z], point.y + 0.1);
        } else {
          onPickUp(data.uid);
        }
      }}
      onPointerOver={() => document.body.style.cursor = 'pointer'}
      onPointerOut={() => document.body.style.cursor = 'auto'}
    >
      <group scale={modelScale} position={normalizedOffset}>
        <primitive object={clone} />
      </group>
      {data.catalogId.toLowerCase().includes('caja') && <CashRegister3D />}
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
    
    const newPlaced: PlacedFurniture = {
      uid: holdingFurniture.uid,
      catalogId: holdingFurniture.catalogId,
      model: holdingFurniture.model,
      color: holdingFurniture.color,
      position: pos,
      rotation
    };

    setPlacedFurniture([...placedFurniture, newPlaced]);
    
    useSimulationStore.setState({ holdingFurniture: null } as any);
  };

  const handleCancel = () => {
    useSimulationStore.setState({ holdingFurniture: null } as any);
  };

  const handlePickUp = (uid: string) => {
    const item = placedFurniture.find(f => f.uid === uid);
    if (!item) return;

    const alreadyOwned = furnitureInventory.some((f: any) => f.uid === item.uid);
    if (!alreadyOwned) {
      setFurnitureInventory([...furnitureInventory, { uid: item.uid, catalogId: item.catalogId, color: item.color }]);
    }
    setPlacedFurniture(placedFurniture.filter(f => f.uid !== uid));
    
    alert("Mueble devuelto al inventario del celular.");
  };

  return (
    <group>
      {placedFurniture.map(item => (
        <PlacedItem key={item.uid} data={item} onPickUp={handlePickUp} />
      ))}

      {holdingFurniture && (
        <SpawningFurniture 
          holdingData={holdingFurniture} 
          onPlace={handlePlace} 
          onCancel={handleCancel}
        />
      )}
    </group>
  );
};

export default FurnitureSystem;

preloadGLTFModel(MODELOS_3D.mesaCajaRegistradora);
preloadGLTFModel(MODELOS_3D.estanteIndividual);