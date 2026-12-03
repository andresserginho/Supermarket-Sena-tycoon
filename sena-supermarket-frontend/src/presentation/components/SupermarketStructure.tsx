import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTFModel } from '../utils/gltfLoader';
import { addMeshColliderFromMesh, meshColliders, supermarketFloorColliders, worldColliders } from '../utils/colliders';
import {
  registerSupermarketFloorMesh,
  setSupermarketBounds,
  setSupermarketFloorY,
} from '../../application/data/supermarketBounds';

interface SupermarketStructureProps {
  position: [number, number, number];
  modelUrl: string;
}

const StructurePart: React.FC<{ modelUrl: string }> = ({ modelUrl }) => {
  const { scene } = useGLTFModel(modelUrl);
  const groupRef = useRef<THREE.Group>(null);
  const cloned = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if (!(child as THREE.Light).isLight) return;
      const light = child as THREE.Light;
      light.intensity = 0;
      light.visible = false;
      light.castShadow = false;
    });
    return clone;
  }, [scene]);

  useEffect(() => {
    const structureGroup = groupRef.current;
    if (!structureGroup) return;

    structureGroup.updateMatrixWorld(true);
    const floorBoxes: THREE.Box3[] = [];
    const structureMeshes: THREE.Mesh[] = [];
    const unregisterFloorMeshes: Array<() => void> = [];

    structureGroup.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;

      const mesh = child as THREE.Mesh;
      mesh.frustumCulled = true;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const worldBounds = new THREE.Box3().setFromObject(mesh);
      const worldSize = worldBounds.getSize(new THREE.Vector3());
      if (
        worldSize.y <= 0.025 &&
        worldSize.x * worldSize.z > 12 &&
        worldBounds.max.y < 0.25
      ) {
        worldBounds.min.y = worldBounds.max.y - 0.04;
        floorBoxes.push(worldBounds);
        supermarketFloorColliders.push(worldBounds);
        worldColliders.push(worldBounds);
        mesh.userData.supermarketFloor = true;
        materials.forEach((material) => {
          material.side = THREE.DoubleSide;
          if (
            material.name.trim().toLowerCase() === 'piso' &&
            material instanceof THREE.MeshStandardMaterial
          ) {
            material.normalMap = null;
            material.metalness = 0;
          }
          material.needsUpdate = true;
        });
        unregisterFloorMeshes.push(registerSupermarketFloorMesh(mesh));
      }

      const materialNames = materials.map((material) => material.name.toLowerCase()).join(' ');
      const objectNames: string[] = [];
      let ancestor: THREE.Object3D | null = child;
      while (ancestor) {
        objectNames.push(ancestor.name.toLowerCase());
        ancestor = ancestor.parent;
      }
      const nodeName = `${objectNames.join(' ')} ${materialNames}`.toLowerCase();
      const isGlass = materials.some((material) =>
        material.transparent ||
        material.name.toLowerCase().includes('glass') ||
        ((material as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0.5,
      );
      if (!isGlass && !/door|puerta|entrada|plant|planta|letrero|logo|sena/.test(nodeName)) {
        structureMeshes.push(addMeshColliderFromMesh(mesh));
      }
    });

    if (floorBoxes.length > 0) {
      const floorBounds = floorBoxes.reduce((bounds, box) => bounds.union(box), floorBoxes[0].clone());
      setSupermarketBounds(
        floorBounds.min.x + 0.3,
        floorBounds.max.x - 0.3,
        floorBounds.min.z + 0.3,
        floorBounds.max.z - 0.3,
      );
      setSupermarketFloorY(floorBounds.max.y);
    } else {
      console.error(`No se encontró una malla de piso transitable en ${modelUrl}.`);
    }

    return () => {
      floorBoxes.forEach((box) => {
        const worldIndex = worldColliders.indexOf(box);
        if (worldIndex >= 0) worldColliders.splice(worldIndex, 1);
        const floorIndex = supermarketFloorColliders.indexOf(box);
        if (floorIndex >= 0) supermarketFloorColliders.splice(floorIndex, 1);
      });
      unregisterFloorMeshes.forEach((unregister) => unregister());
      structureMeshes.forEach((mesh) => {
        const meshIndex = meshColliders.indexOf(mesh);
        if (meshIndex >= 0) meshColliders.splice(meshIndex, 1);
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => material.dispose());
      });
    };
  }, [cloned, modelUrl]);

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
    </group>
  );
};

export const SupermarketStructure: React.FC<SupermarketStructureProps> = ({ position, modelUrl }) => (
  <group position={position}>
    <StructurePart modelUrl={modelUrl} key={modelUrl} />
    <InteriorLights />
  </group>
);

const InteriorLights: React.FC = () => {
  return (
    <>
      {[-4, 0, 4].flatMap((x) =>
        [-2.7, 2.7].map((z) => (
          <pointLight
            key={`${x}-${z}`}
            position={[x, 4.7, z]}
            color="#ffffff"
            intensity={1}
            distance={9}
            decay={2}
          />
        )),
      )}
    </>
  );
};
