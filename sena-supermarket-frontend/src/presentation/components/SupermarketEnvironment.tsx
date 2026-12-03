// src/presentation/components/SupermarketEnvironment.tsx
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTFModel } from '../utils/gltfLoader';
import { CarTraffic } from './CarTraffic';
import { SupermarketExpansions } from './SupermarketExpansions';
import { SupermarketStructure } from './SupermarketStructure';
import { CustomerNavigation } from './CustomerNavigation';
import DefaultCashRegister from './DefaultCashRegister';
import { addGroundCollider, clearColliders, registerObjectMeshColliders, removeObjectMeshColliders } from '../utils/colliders';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { useSimulationStore } from '../../application/store/useSimulationStore';

const SUPERMARKET_CONFIG = {
  position: [0, 0, 0] as [number, number, number],
};

const BUILDING_MODELS = {
  edificio3: MODELOS_3D.edificio3,
  caricaturesco: MODELOS_3D.edificio1,   
  abandonado: MODELOS_3D.edificiosAbandonados,
  adxo: MODELOS_3D.tiendaAdxo,
  cafe: MODELOS_3D.tienda3,
};

interface BuildingPlacement {
  model: string;
  position: [number, number, number];
  scale: number;
  rotationY: number;
}

const BUILDINGS_DATA: BuildingPlacement[] = [
  { model: BUILDING_MODELS.edificio3, position: [13, 8.2, -60], scale: 1.5, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [11.9, 0.08, -45], scale: 1.5, rotationY: Math.PI },
  { model: BUILDING_MODELS.edificio3, position: [15, 10.9, -30], scale: 2, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [11.9, 0.08, -15], scale: 1.5, rotationY: Math.PI },
  { model: BUILDING_MODELS.edificio3, position: [13.5, 8.2, 0], scale: 1.5, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [11.9, 0.08, 10], scale: 1.5, rotationY: Math.PI },
  { model: BUILDING_MODELS.edificio3, position: [14.38, 9.9, 23], scale: 1.8, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [11.9, 0.08, 35], scale: 1.5, rotationY: Math.PI },
  { model: BUILDING_MODELS.edificio3, position: [14.38, 9.9, 48], scale: 1.8, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.adxo, position: [1, 0.08, 48], scale: 1, rotationY: -Math.PI / 2 },
  { model: BUILDING_MODELS.edificio3, position: [-13.7, 7.4, -67], scale: 1.5, rotationY: Math.PI / 2 },
  { model: BUILDING_MODELS.cafe, position: [-14.35, 0, -45], scale: 1, rotationY: Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [-12.5, 0.08, -33], scale: 1.5, rotationY: 0 },
  { model: BUILDING_MODELS.edificio3, position: [-14, 8.3, -23], scale: 1.5, rotationY: Math.PI / 2 },
  { model: BUILDING_MODELS.edificio3, position: [-14.3, 9.9, 25], scale: 1.8, rotationY: Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [-12, 0.08, 38], scale: 1.5, rotationY: 0 },
  { model: BUILDING_MODELS.edificio3, position: [-14.3, 9.9, 49], scale: 1.8, rotationY: Math.PI / 2 },
  { model: BUILDING_MODELS.caricaturesco, position: [-12, 0.08, 62], scale: 1.5, rotationY: 0 },
  { model: BUILDING_MODELS.abandonado, position: [-10.8, 2, 83], scale: 1.5, rotationY: -Math.PI / 2 },
];

const BUILDING_VIEW_CHECK_INTERVAL = 0.15;

// Componente para registrar el andén/acera en worldColliders
function Sidewalk({ position, args, color = '#cbd5e1' }: { position: [number, number, number]; args: [number, number]; color?: string }) {
  const meshRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.updateMatrixWorld(true);
      addGroundCollider(meshRef.current);
    }
  }, []);

  return (
    <mesh ref={meshRef} position={position} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={args} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
}

function ExternalBuilding({
  modelPath,
  position,
  scale,
  rotationY,
}: {
  modelPath: string;
  position: [number, number, number];
  scale: number;
  rotationY: number;
}) {
  const { scene } = useGLTFModel(modelPath);
  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);
    clone.position.set(...position);
    clone.scale.setScalar(scale);
    clone.rotation.set(0, rotationY, 0);
    return clone;
  }, [scene, position, scale, rotationY]);

  useEffect(() => {
    clonedScene.updateMatrixWorld(true);
    const colliders = registerObjectMeshColliders(clonedScene);

    return () => {
      removeObjectMeshColliders(colliders);
    };
  }, [clonedScene]);

  return (
    <primitive object={clonedScene} />
  );
}

function VisibleBuilding({ modelPath, position, scale = 1, rotationY = 0 }: {
  modelPath: string;
  position: [number, number, number];
  scale?: number;
  rotationY?: number;
}) {
  const camera = useThree((state) => state.camera);
  const [isInView, setIsInView] = useState(false);
  const checkTimer = useRef(0);
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const projectionViewMatrix = useMemo(() => new THREE.Matrix4(), []);
  const bounds = useMemo(() => new THREE.Sphere(), []);

  useFrame((_, delta) => {
    checkTimer.current += delta;
    if (checkTimer.current < BUILDING_VIEW_CHECK_INTERVAL) return;
    checkTimer.current = 0;

    camera.updateMatrixWorld();
    projectionViewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projectionViewMatrix);

    const isTower = modelPath === BUILDING_MODELS.edificio3;
    const halfWidth = (isTower ? 3.5 : 4) * scale;
    const halfHeight = (isTower ? 7 : 2.5) * scale;
    const halfDepth = (isTower ? 3.5 : 3.5) * scale;
    bounds.center.set(
      position[0],
      position[1] + (isTower ? 0 : halfHeight),
      position[2],
    );
    bounds.radius = Math.sqrt(halfWidth ** 2 + halfHeight ** 2 + halfDepth ** 2);

    const nextIsInView = frustum.intersectsSphere(bounds);
    setIsInView((current) => current === nextIsInView ? current : nextIsInView);
  });

  return (
    isInView ? (
      <Suspense fallback={null}>
        <ExternalBuilding
          modelPath={modelPath}
          position={position}
          scale={scale}
          rotationY={rotationY}
        />
      </Suspense>
    ) : null
  );
}

interface SupermarketEnvironmentProps {
  level?: number;
  onPlayerHit?: (damage: number) => void;
  xrOriginRef?: React.RefObject<THREE.Group | null>;
}

export const SupermarketEnvironment: React.FC<SupermarketEnvironmentProps> = ({ 
  level = 1, 
  onPlayerHit,
  xrOriginRef,
}) => {
  const hasFullSupermarket = useSimulationStore((state) => state.hasFullSupermarket);

  useEffect(() => {
    return () => {
      clearColliders();
    };
  }, []);

  const { position } = SUPERMARKET_CONFIG;

  return (
    <group>
      {/* Carretera Principal */}
      <Sidewalk position={[0, 0.05, 0]} args={[10, 180]} color="#1e293b" />

      {/* Líneas de carretera */}
      <mesh position={[-0.1, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.15, 180]} />
        <meshStandardMaterial color="#eab308" />
      </mesh>
      <mesh position={[0.1, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.15, 180]} />
        <meshStandardMaterial color="#eab308" />
      </mesh>

      {/* Paso Peatonal */}
      <group position={[0, 0.06, 5]}>
        {Array.from({ length: 8 }).map((_, i) => (
          <mesh key={i} position={[-3.5 + i * 1.0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.5, 5.0]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}
      </group>

      {/* Andenes Blancos con Colisionadores Físicos */}
      <Sidewalk position={[-14.90, 0.02, 0]} args={[20, 180]} />
      <Sidewalk position={[15.85, 0.08, 4]} args={[22, 180]} />

      <Suspense fallback={null}>
        <SupermarketStructure
          key={hasFullSupermarket ? MODELOS_3D.supermercadoCompleto : MODELOS_3D.supermercadoFinal}
          position={position}
          modelUrl={hasFullSupermarket ? MODELOS_3D.supermercadoCompleto : MODELOS_3D.supermercadoFinal}
        />
      </Suspense>
      <Suspense fallback={null}>
        <CustomerNavigation />
      </Suspense>
      <DefaultCashRegister />

      <Suspense fallback={null}>
        {BUILDINGS_DATA.map((b, index) => (
          <VisibleBuilding
            key={index}
            modelPath={b.model}
            position={b.position}
            scale={b.scale}
            rotationY={b.rotationY}
          />
        ))}
      </Suspense>

      <BoundaryWall position={[26.20, 2.5, 0]} args={[0.5, 5, 180]} />
      <BoundaryWall position={[-24, 2.5, 0]} args={[0.5, 5, 180]} />

      <group position={[0, 0, -80]}>
        <mesh position={[0, 2.5, 0]}>
          <planeGeometry args={[60, 5]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
        <mesh position={[0, 2.50, 170]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[60, 5]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
      </group>

      <CarTraffic onPlayerHit={onPlayerHit} xrOriginRef={xrOriginRef} />
      <SupermarketExpansions level={hasFullSupermarket ? 1 : level} />
    </group>
  );
};

function BoundaryWall({ position, args }: { position: [number, number, number]; args: [number, number, number] }) {
  const meshRef = React.useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (!meshRef.current) return;
    const colliders = registerObjectMeshColliders(meshRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, []);

  return (
    <mesh ref={meshRef} position={position}>
      <boxGeometry args={args} />
      <meshStandardMaterial color="#475569" roughness={0.7} />
    </mesh>
  );
}